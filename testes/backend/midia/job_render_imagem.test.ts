// F2 · T-3 · Job render_imagem (spec: render-comfyui — Imagem):
//  - render_imagem_bem_sucedida: o PNG chega em
//    projetos/<alias>/cena_<ordem>/imagem.png no workspace + job 'concluido'
//  - render_imagem_comfyui_fora: ComfyUI não responde → job 'erro'
//    com mensagem em pt-BR e sugestao preenchidos (spec: "ComfyUI indisponível")
// ComfyUI fake: http.createServer real em porta efêmera — sem mock de fetch
// (padrão F0 T-12). O /view devolve um PNG 1x1 verdadeiro.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_manipulador_render_imagem } from '../../../backend/midia/job_render_imagem'
import { criar_job, listar_jobs } from '../../../backend/fila/fila_jobs'
import { executar_como_job, type ApoioJob } from '../../../backend/fila/ciclo_job'
import { criar_manipuladores } from '../../../backend/fila/manipuladores_jobs'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { url_da_placa } from '../../../backend/fila/agendador_gpu'
import { INTERVALO_POLL_MS } from '../../../backend/comfyui/servico_comfyui'
import { criar_relogio_falso } from '../../apoio/relogio_falso'
import { na_url, rodar_job } from '../../apoio/rodar_job'
import { criar_projeto } from '../../../backend/projetos/projetos'
import { assinatura_imagem_atual } from '../../../backend/midia/assinatura_cena'
import { prompt_da_cena } from '../../../backend/midia/prompt_cena'
import { canal_semente } from '../../apoio/canal_semente'

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

interface ComfyFake {
  server: Server
  url: string
  interrupcoes: () => number
}

// executor-jobs · 3.2b · `conclui_no`: o /history só traz a saída a partir desse poll (1-based);
// antes vem vazio. Conta os POST /interrupt (3.2c).
function criar_comfyui_fake(conclui_no = 1): Promise<ComfyFake> {
  let polls = 0
  let interrupcoes = 0
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/prompt') {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ prompt_id: 'f2-render-id' }))
        return
      }
      if (req.method === 'POST' && req.url === '/interrupt') {
        interrupcoes++
        res.writeHead(200).end()
        return
      }
      if (req.url === '/history/f2-render-id') {
        polls++
        res.writeHead(200, { 'Content-Type': 'application/json' })
        if (polls < conclui_no) {
          res.end('{}')
          return
        }
        res.end(
          JSON.stringify({
            'f2-render-id': {
              status: { completed: true, status_str: 'success' },
              outputs: { '9': { images: [{ filename: 'cena_00001_.png', subfolder: '', type: 'output' }] } },
            },
          }),
        )
        return
      }
      if (req.url?.startsWith('/view?') && req.url.includes('cena_00001_.png')) {
        res.writeHead(200, { 'Content-Type': 'image/png' })
        res.end(PNG_1X1)
        return
      }
      res.writeHead(404).end()
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({ server, url: `http://127.0.0.1:${port}`, interrupcoes: () => interrupcoes })
    })
  })
}

// Devolve um http://127.0.0.1:<porta> sem nenhum servidor ouvindo (ComfyUI "ausente").
async function url_fora_do_ar(): Promise<string> {
  const s = http.createServer()
  await new Promise<void>((resolve) => s.listen(0, '127.0.0.1', resolve))
  const port = (s.address() as AddressInfo).port
  s.close()
  return `http://127.0.0.1:${port}`
}

let dir_app: string
let workspace: string
let banco: DatabaseSync
let comfyui_fake: ComfyFake | null = null

beforeAll(async () => {
  comfyui_fake = await criar_comfyui_fake()
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-f2-ri-app-'))
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-f2-ri-ws-'))
  banco = abrir_banco(path.join(dir_app, 'teste.sqlite'))
})

afterAll(() => {
  banco.close()
  comfyui_fake?.server.close()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* já removido */ }
  try { rmSync(workspace, { recursive: true, force: true }) } catch { /* já removido */ }
})

describe('F2 T-3 — job render_imagem', () => {
  const manipulador = (url_comfyui: string) => na_url(url_comfyui, criar_manipulador_render_imagem({ relogio: relogio_real }))

  it('render_imagem_bem_sucedida: PNG salvo em projetos/<alias>/cena_<n>/imagem.png + job concluido', async () => {
    const job = await rodar_job(
      banco,
      'render_imagem',
      manipulador(comfyui_fake!.url),
      {
        alias: 'meu-video',
        ordem: 1,
        prompt: 'Cena de abertura com Ana atravessando a floresta',
        seed: 42,
        workspace,
      },
    )

    expect(job.status, 'job deve concluir').toBe('concluido')
    expect(job.progresso).toBe(100)
    const caminho_esperado = path.join(workspace, 'projetos', 'meu-video', 'cena_1', 'imagem.png')
    expect(existsSync(caminho_esperado), 'PNG deve existir no workspace').toBe(true)
    expect(readFileSync(caminho_esperado).equals(PNG_1X1), 'conteúdo deve ser o PNG do ComfyUI').toBe(true)
    expect(listar_jobs(banco).filter((j) => j.nome === 'render_imagem').at(-1)!.id).toBe(job.id)
  })

  it('render_imagem_comfyui_fora: job "erro" com mensagem pt-BR e sugestao', async () => {
    const job = await rodar_job(
      banco,
      'render_imagem',
      manipulador(await url_fora_do_ar()),
      { alias: 'meu-video', ordem: 2, prompt: 'Cena 2', seed: 7, workspace },
    )

    expect(job.status, 'job deve falhar').toBe('erro')
    expect(job.mensagem, 'mensagem pt-BR no registro da fila').toBeTruthy()
    expect(job.sugestao, 'sugestão no registro da fila').toBeTruthy()
    expect(existsSync(path.join(workspace, 'projetos', 'meu-video', 'cena_2', 'imagem.png'))).toBe(false)
  })
})

// executor-jobs · 3.2b/3.2c · Manipulador `render_imagem` rodando por `executar_como_job`.
describe('executor-jobs — manipulador render_imagem', () => {
  function dados_cena(ordem: number) {
    return { alias: 'video-exec', ordem, prompt: `Cena ${ordem}`, seed: 3, workspace }
  }

  it('progresso estimado com ComfyUI falso', async () => {
    const fake = await criar_comfyui_fake(3)
    try {
      const relogio = criar_relogio_falso()
      const manipulador = na_url(fake.url, criar_manipulador_render_imagem({ relogio }))
      const job = criar_job(banco, { nome: 'render_imagem', parametros: dados_cena(7) })
      const chamadas: Array<{ progresso: number; etapa: string | null | undefined }> = []
      const gerando = (): number => chamadas.filter((c) => c.etapa === 'Gerando imagem').length
      const execucao = executar_como_job(
        { banco, relogio },
        { job_id: job.id, signal: new AbortController().signal },
        (apoio: ApoioJob) =>
          manipulador({
            ...apoio,
            reportar: (progresso, etapa) => {
              chamadas.push({ progresso, etapa })
              apoio.reportar(progresso, etapa)
            },
          }),
      )

      await vi.waitFor(() => expect(gerando()).toBe(1))
      await relogio.avancar(INTERVALO_POLL_MS)
      await vi.waitFor(() => expect(gerando()).toBe(2))
      await relogio.avancar(INTERVALO_POLL_MS)
      const final = await execucao

      const etapas = chamadas.map((c) => c.etapa)
      expect(etapas[0]).toBe('Na fila do ComfyUI')
      expect(chamadas[0].progresso).toBe(5)
      expect(etapas.at(-1)).toBe('Salvando arquivo')
      expect(chamadas.at(-1)!.progresso).toBe(95)
      const progresso_gerando = chamadas.filter((c) => c.etapa === 'Gerando imagem').map((c) => c.progresso)
      expect(progresso_gerando).toHaveLength(3)
      expect(etapas.slice(1, -1).every((e) => e === 'Gerando imagem')).toBe(true)
      for (let i = 0; i < progresso_gerando.length; i++) {
        expect(progresso_gerando[i]).toBeLessThanOrEqual(90)
        expect(progresso_gerando[i]).toBeCloseTo(Math.min(90, 10 + (80 * i * INTERVALO_POLL_MS) / 30000))
        if (i > 0) expect(progresso_gerando[i]).toBeGreaterThan(progresso_gerando[i - 1])
      }

      expect(final!.status).toBe('concluido')
      expect(final!.progresso).toBe(100)
      expect(existsSync(path.join(workspace, 'projetos', 'video-exec', 'cena_7', 'imagem.png'))).toBe(true)
    } finally {
      fake.server.close()
    }
  })

  it('abort interrompe o ComfyUI', async () => {
    const fake = await criar_comfyui_fake(99)
    try {
      const relogio = criar_relogio_falso()
      const manipulador = na_url(fake.url, criar_manipulador_render_imagem({ relogio }))
      const job = criar_job(banco, { nome: 'render_imagem', parametros: dados_cena(8) })
      const ctl = new AbortController()
      let gerando = 0
      const execucao = executar_como_job({ banco, relogio }, { job_id: job.id, signal: ctl.signal }, (apoio: ApoioJob) =>
        manipulador({
          ...apoio,
          reportar: (progresso, etapa) => {
            if (etapa === 'Gerando imagem') gerando++
            apoio.reportar(progresso, etapa)
          },
        }),
      )

      await vi.waitFor(() => expect(gerando).toBe(1))
      ctl.abort()
      const final = await execucao

      expect(final!.status).toBe('interrompido')
      expect(fake.interrupcoes()).toBe(1)
      expect(existsSync(path.join(workspace, 'projetos', 'video-exec', 'cena_8', 'imagem.png'))).toBe(false)
    } finally {
      fake.server.close()
    }
  })

  it('render_imagem fica registrado em criar_manipuladores', () => {
    const registro = criar_manipuladores({ banco, relogio: relogio_real, url_ollama: 'http://127.0.0.1:1' })
    expect(typeof registro.render_imagem).toBe('function')
  })
})

// episodio-editavel � 1.3 � O job grava `assinatura_imagem` da cena s� ao concluir.
describe('episodio-editavel � assinatura_imagem gravada pelo job', () => {
  function cena_nova() {
    const projeto = criar_projeto(banco, {
      canal_id: canal_semente(banco),
      titulo: `Projeto assin ${Math.random().toString(36).slice(2, 8)}`,
      descricao: 'teste',
      modelo: 'm',
      resolucao: '720p',
      duracao_cena_s: 5,
      num_cenas: 1,
      modo_voz: 'narrado',
      voz_narrador: 'pf_dora',
    })
    banco
      .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?)')
      .run(`c-${projeto.id}`, projeto.id, 1, 'Cena de teste', 'b'.repeat(16), Date.now())
    return projeto
  }
  const ler = (id: string) =>
    (banco.prepare('SELECT assinatura_imagem AS a FROM cenas WHERE projeto_id = ? AND ordem = 1').get(id) as { a: string | null }).a

  function rodar(url: string, projeto: ReturnType<typeof cena_nova>) {
    const m = prompt_da_cena(banco, projeto, 1)
    return rodar_job(
      banco,
      'render_imagem',
      na_url(url, criar_manipulador_render_imagem({ relogio: relogio_real, banco })),
      { alias: projeto.alias, ordem: 1, prompt: m.positivo, negativo: m.negativo, seed: m.seed, workspace },
      { projeto_id: projeto.id },
    )
  }

  it('ao concluir, grava a assinatura igual � atual', async () => {
    const projeto = cena_nova()
    expect(ler(projeto.id)).toBeNull()
    const job = await rodar(comfyui_fake!.url, projeto)
    expect(job.status).toBe('concluido')
    expect(ler(projeto.id)).toBe(assinatura_imagem_atual(banco, projeto, 1))
  })

  it('em erro, a assinatura continua nula', async () => {
    const projeto = cena_nova()
    const job = await rodar(await url_fora_do_ar(), projeto)
    expect(job.status).toBe('erro')
    expect(ler(projeto.id)).toBeNull()
  })
})

// kits-e-motores · 3.6 (D8) · O apoio traz a URL da placa gravada no job; o manipulador só fala com ela.
describe('kits-e-motores 3.6 — URL da placa no render_imagem', () => {
  const dados = (ordem: number) => ({ alias: 'video-placa', ordem, prompt: `Cena ${ordem}`, seed: 5, workspace })

  it('job na placa 1 com a lista ["0","1"] recebe a URL da porta 8189', async () => {
    const lista = ['0', '1']
    const job = criar_job(banco, { nome: 'render_imagem', parametros: dados(11) })
    let url: string | null | undefined
    const final = await executar_como_job(
      { banco, relogio: relogio_real },
      { job_id: job.id, signal: new AbortController().signal, gpu: '1', url_placa: (g) => url_da_placa(g ?? '', lista) },
      async (apoio) => { url = apoio.url_comfyui },
    )
    expect(final!.status).toBe('concluido')
    expect(final!.gpu).toBe('1')
    expect(url).toBe('http://127.0.0.1:8189')
  })

  it('placa fora da lista (job na 0, lista ["1"]): erro pt-BR pedindo para tentar de novo, sem falar com o ComfyUI', async () => {
    const lista = ['1']
    const job = criar_job(banco, { nome: 'render_imagem', parametros: dados(12) })
    const final = await executar_como_job(
      { banco, relogio: relogio_real },
      { job_id: job.id, signal: new AbortController().signal, gpu: '0', url_placa: (g) => url_da_placa(g ?? '', lista) },
      criar_manipulador_render_imagem({ relogio: relogio_real }),
    )
    expect(final!.status).toBe('erro')
    expect(final!.mensagem).toBe('A placa 0 não está mais na lista do ComfyUI.')
    expect(final!.sugestao).toBe('Tente de novo: o job volta para a fila e pega uma placa ativa.')
    expect(existsSync(path.join(workspace, 'projetos', 'video-placa', 'cena_12', 'imagem.png'))).toBe(false)
  })

  it('o manipulador fala com a URL do apoio (a da placa), não com uma URL global', async () => {
    const final = await rodar_job(banco, 'render_imagem', na_url(comfyui_fake!.url, criar_manipulador_render_imagem({ relogio: relogio_real }), '1'), dados(13))
    expect(final.status).toBe('concluido')
    expect(existsSync(path.join(workspace, 'projetos', 'video-placa', 'cena_13', 'imagem.png'))).toBe(true)
  })
})
