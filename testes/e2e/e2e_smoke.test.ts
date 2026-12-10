// F0 · T-15 · Smoke de integração final (C-1…C-13): o fluxo completo sobre a
// API real (perfil fake de GPUs), na ordem em que o usuário o percorre em dev:
// abertura → tema → primeiro uso → recursos → ferramentas → fila (prioridade,
// falha, interrupção, retomar) → SSE ao vivo → contratos → Ollama local.
// As verificações na tela ([V]) já foram confirmadas pelo usuário (T-6, T-7,
// T-11, T-14); aqui se prova o caminho de dados de ponta a ponta.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco, obter_config } from '../../backend/nucleo/banco'
import {
  ao_fechar_aplicacao,
  criar_job,
  falhar_job,
  marcar_executando,
  prontos_para_agendar,
} from '../../backend/fila/fila_jobs'
import { listar_modelos, obter_versao } from '../../backend/ollama/servico_ollama'
import { validar_saida_job } from '../../backend/fila/esquema_saida_job'
import { criar_servidor, type InstanciaServidor } from '../../backend/nucleo/servidor'
import type { ProbesFerramentas } from '../../backend/ferramentas/ferramentas'
import { criar_manipulador_controlado } from '../apoio/manipulador_controlado'

let dir_app: string
let inst: InstanciaServidor | null = null
let base: string

// Especificação (riscos): C-3/C-4/C-13 usam inventário fake injetável.
const fonte_fakes = {
  listar_gpus: () => [
    { nome: 'NVIDIA GPU (fake A)', vram_total_gb: 12, vram_livre_gb: 9 },
    { nome: 'NVIDIA GPU (fake B)', vram_total_gb: 8, vram_livre_gb: 5 },
  ],
  informar_cpu: () => ({ nome: 'CPU do smoke', nucleos: 16 }),
  informar_ram: () => ({ total_gb: 64, livre_gb: 40 }),
  informar_driver: () => null, // ativar-cuda-gpu · T-0.1 (D-4): fake sem driver
}

// estabilizar-base · D3: probes falsas deixam o painel de ferramentas
// determinístico (só o ffmpeg presente), sem depender da máquina.
const probes_fakes: ProbesFerramentas = {
  ffmpeg_binario: () => 'ferramentas/ffmpeg/ffmpeg.exe',
  ollama_version: async () => null,
  python_binario: () => null,
  comfyui_saude: async () => false,
  comfyui_repo_presente: async () => false,
  comfyui_deps_ok: async () => false,
  comfyui_torch_cuda: async () => false,
}

const ctl_teste = criar_manipulador_controlado()

beforeAll(async () => {
  // Banco do app em diretório temporário: o smoke não pode poluir o workspace real.
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-smoke-'))
  const instancia = criar_servidor({
    caminho_banco: path.join(dir_app, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_fakes,
    probes: probes_fakes,
    // executor-jobs · 2.5 · As transições do job vêm do executor com um manipulador de teste.
    manipuladores: { teste: ctl_teste.manipulador },
  })
  await instancia.iniciar()
  inst = instancia
  base = `http://127.0.0.1:${instancia.porta}`
})

afterAll(() => {
  void inst?.parar()
  try {
    rmSync(dir_app, { recursive: true, force: true })
  } catch {
    /* diretório temporário; pode já ter sido removido */
  }
})

interface Quadro {
  tipo: string
  dados: Record<string, unknown>
}

describe('F0 T-15 · smoke final (C-1…C-13)', () => {
  it('C-1 abertura/tema: /status ok; tema padrão escuro; persiste em reabrir o banco', async () => {
    const status = (await (await fetch(`${base}/status`)).json()) as {
      ok: boolean
      nome: string
      versao: string
    }
    expect(status.ok).toBe(true)
    expect(status.nome).toBe('Gangoy Vídeos')
    expect(status.versao).toBeTruthy()

    const tema = (await (await fetch(`${base}/api/tema`)).json()) as { tema: string }
    expect(tema.tema).toBe('escuro')

    const trocou = await fetch(`${base}/api/tema`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tema: 'escuro' }),
    })
    expect(trocou.status).toBe(200)

    // "Reabrir o app": lê o MESMO arquivo de novo, do zero.
    const banco2 = abrir_banco(path.join(dir_app, 'gangoy.sqlite'))
    try {
      expect(obter_config(banco2, 'tema')).toBe('escuro')
    } finally {
      banco2.close()
    }
  })

  it('C-2 primeiro uso: workspace não confirmado → confirma caminho absoluto → pronto', async () => {
    const antes = (await (await fetch(`${base}/api/workspace`)).json()) as {
      pronto: boolean
      sugestao: string
    }
    expect(antes.pronto).toBe(false)
    expect(antes.sugestao.length).toBeGreaterThan(0)

    const confirmou = await fetch(`${base}/api/workspace`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caminho: path.join(dir_app, 'GangoyVideosWorkspace') }),
    })
    expect(confirmou.status).toBe(200)
    const depois = (await (await fetch(`${base}/api/workspace`)).json()) as { pronto: boolean }
    expect(depois.pronto).toBe(true)
  })

  it('C-13 recursos: 2 GPUs (nome/total/livre) + classe recomendada por eixo', async () => {
    const corpo = (await (await fetch(`${base}/api/recursos`)).json()) as {
      recursos: {
        gpus: Array<{
          nome: string
          vram_total_gb: number
          vram_livre_gb: number
          classes: { llm: string; imagem: string; movimento: string }
        }>
        cpu: { nome: string; nucleos: number }
        ram: { total_gb: number; livre_gb: number }
      }
    }
    expect(corpo.recursos.gpus).toHaveLength(2)
    expect(corpo.recursos.gpus[0]).toMatchObject({
      nome: 'NVIDIA GPU (fake A)',
      vram_total_gb: 12,
      vram_livre_gb: 9,
      classes: { llm: 'grande', imagem: 'alta', movimento: '4k' },
    })
    expect(corpo.recursos.gpus[1]).toMatchObject({
      classes: { llm: 'medio', imagem: 'media', movimento: '1080p' },
    })
    expect(corpo.recursos.cpu.nucleos).toBe(16)
    expect(corpo.recursos.ram.total_gb).toBe(64)
  })

  it('C-5 ferramentas: as 8 presentes, com estado válido e mensagem em pt-BR', async () => {
    // F2 · T-4 · ComfyUI entra no painel (spec ferramentas-ollama — MODIFIED).
    // vozes-padrao · 3.5 · Kokoro fora do painel (spec ferramentas-ollama).
    const corpo = (await (await fetch(`${base}/api/ferramentas`)).json()) as {
      ferramentas: Array<{ nome: string; estado: string; mensagem: string }>
    }
    expect(corpo.ferramentas.map((f) => f.nome).sort()).toEqual([
      'comfyui', 'download', 'ffmpeg', 'navegador_render', 'ollama', 'python', 'transcritor', 'voxcpm', // vozes-gratis 2.6; estudar-referencias 1.1; narracao-primeiro 6.1
    ])
    const por_nome = Object.fromEntries(corpo.ferramentas.map((f) => [f.nome, f.estado]))
    expect(por_nome.ffmpeg).toBe('ok')
    expect(por_nome.comfyui).toBe('ausente')
    for (const f of corpo.ferramentas) {
      expect(['ok', 'ausente', 'falha']).toContain(f.estado)
      expect(f.mensagem.length).toBeGreaterThan(5)
    }
  })

  it('C-7 fila: interativo enfileirado após um batch entra antes dele', () => {
    const banco = inst?.banco
    expect(banco).toBeDefined()
    const batch = criar_job(banco!, { nome: 'lote do smoke', gpu: 'gpu0', prioridade: 'batch' })
    const interativo = criar_job(banco!, {
      nome: 'preview do smoke',
      gpu: 'gpu0',
      prioridade: 'interativo',
    })
    const ids = prontos_para_agendar(banco!).map((j) => j.id)
    expect(ids.indexOf(interativo.id)).toBeLessThan(ids.indexOf(batch.id))
  })

  it('C-8 falha: mensagem + sugestao estruturadas, devolvidas pela API', async () => {
    const banco = inst?.banco
    expect(banco).toBeDefined()
    const job = criar_job(banco!, { nome: 'render do smoke', gpu: 'gpu0' })
    falhar_job(banco!, job.id, 'VRAM insuficiente para o modelo.', 'Reduza a resolução.', Date.now())

    const corpo = (await (await fetch(`${base}/api/jobs`)).json()) as {
      jobs: Array<{ id: string; status: string; mensagem: string | null; sugestao: string | null }>
    }
    const achado = corpo.jobs.find((j) => j.id === job.id)
    expect(achado?.status).toBe('erro')
    expect(achado?.mensagem).toBe('VRAM insuficiente para o modelo.')
    expect(achado?.sugestao).toBe('Reduza a resolução.')
  })

  it('C-10 fechar app: ativo → interrompido; retomar → pendente; nos demais → 409', async () => {
    const banco = inst?.banco
    expect(banco).toBeDefined()
    const job = criar_job(banco!, { nome: 'montagem do smoke', gpu: 'gpu1' })
    marcar_executando(banco!, job.id)
    expect(ao_fechar_aplicacao(banco!, Date.now())).toBeGreaterThanOrEqual(1)

    const corpo = (await (await fetch(`${base}/api/jobs`)).json()) as {
      jobs: Array<{ id: string; status: string }>
    }
    expect(corpo.jobs.find((j) => j.id === job.id)?.status).toBe('interrompido')

    const retomar = await fetch(`${base}/api/jobs/${job.id}/retomar`, { method: 'POST' })
    expect(retomar.status).toBe(200)
    expect(((await retomar.json()) as { job: { status: string } }).job.status).toBe('pendente')

    const pendente = criar_job(banco!, { nome: 'pendente comum' })
    expect((await fetch(`${base}/api/jobs/${pendente.id}/retomar`, { method: 'POST' })).status).toBe(409)
  })

  it('C-9 SSE ao vivo: frame conexão + job_atualizado em cada mudança de status', async () => {
    const controle = new AbortController()
    const res = await fetch(`${base}/api/eventos`, {
      signal: controle.signal,
      headers: { Accept: 'text/event-stream' },
    })
    expect(res.ok).toBe(true)
    expect(res.body).not.toBeNull()
    const leitor = res.body!.getReader()
    const decodificador = new TextDecoder()
    let acumulado = ''

    const proximo_quadro = async (): Promise<Quadro> => {
      for (;;) {
        const corte = acumulado.indexOf('\n\n')
        if (corte !== -1) {
          const bruto = acumulado.slice(0, corte)
          acumulado = acumulado.slice(corte + 2)
          const tipo = bruto.split('\n').find((l) => l.startsWith('event: '))?.slice(7) ?? ''
          const dados_linha = bruto.split('\n').find((l) => l.startsWith('data: '))
          if (tipo) {
            return {
              tipo,
              dados: dados_linha ? (JSON.parse(dados_linha.slice(6)) as Record<string, unknown>) : {},
            }
          }
          continue
        }
        const { done, value } = await leitor.read()
        if (done) throw new Error('stream fechou sem o quadro esperado')
        acumulado += decodificador.decode(value, { stream: true })
      }
    }

    const abertura = await proximo_quadro()
    expect(abertura.tipo).toBe('conexao')

    const criar = await fetch(`${base}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome: 'teste', prioridade: 'interativo' }),
    })
    expect(criar.status).toBe(201)
    const job = ((await criar.json()) as { job: { id: string } }).job
    expect((await proximo_quadro()).dados.job).toMatchObject({ id: job.id, status: 'pendente' })

    expect((await proximo_quadro()).dados.job).toMatchObject({ id: job.id, status: 'executando' })

    ctl_teste.resolver(job.id)
    expect((await proximo_quadro()).dados.job).toMatchObject({ id: job.id, status: 'concluido' })

    controle.abort()
  })

  it('C-11 contratos: saída válida aceita; inválida rejeita citando o campo', () => {
    const valida = validar_saida_job({ ok: true, saida: 'D:\\vid\\final.mp4', duracao_ms: 120 })
    expect(valida.valido).toBe(true)

    const invalida = validar_saida_job({ ok: true, saida: 42 })
    expect(invalida.valido).toBe(false)
    if (!invalida.valido) {
      expect(invalida.problemas.map((p) => p.campo).join(' ')).toContain('duracao_ms')
    }
  })

  it('C-12 Ollama local (quando presente): versão e modelos; mudo → null, sem exceção', async () => {
    const versao = await obter_versao()
    expect(versao === null || typeof versao === 'string').toBe(true)
    if (versao) {
      const modelos = await listar_modelos()
      expect(Array.isArray(modelos)).toBe(true)
    }
  })
})
