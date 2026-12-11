// F3 · T-3.4 · Rotas de voz (spec voz-tts):
//  - GET /api/vozes: 200 SEMPRE com { vozes, avisos }; sem o VoxCPM2 ligado → [] + aviso
//    (nunca 500). O catálogo com o VoxCPM2 fica em voz_voxcpm_sintese e rotas_voz_catalogo.
//  - POST /api/voz/:id: sintetiza TODAS as cenas (um job por cena, em sequência)
//    sem enredo (0 cenas) → 422 orientando gerar o enredo; cena falha → 422
//    "Cena N — <mensagem>" + sugestao + interrompida_na_cena (padrão /api/render)
//  - POST /api/voz/:id/cena/:ordem: uma cena; 404 projeto; 400 pt-BR em ordem
//    inválida/ausente; 200 { ok, cena }; falha do motor → 422 erro/sugestao
//  - GET /api/voz/:id/estado: status do último job `sintetizar_voz` por cena
//    (null = nunca sintetizada) + audio.wav presente no workspace
// Duas instâncias (banco próprio em tmpdir): A "motor presente", B "ausente".
// Ollama fake compartilhado (padrão enredo.test.ts): projeto SEM personagens
// → falante sempre 'narrador'. Motor: fakes injetáveis (padrão F0 T-12).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { AVISO_SEM_PROVEDOR } from '../../../backend/voz/provedores_voz'
import type { PedidoSintese } from '../../../backend/voz/servico_tts'
import { aguardar_jobs, type RespostaJobs } from '../../apoio/aguardar_jobs'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { aguardar_cadeia_enredo, definir_modelo_de_teste, resposta_fake_em_fases } from '../../apoio/auxiliar_enredo'
import { canal_padrao } from '../../apoio/canal_padrao'

// Fake Ollama: devolve um enredo válido com N cenas (N lido do prompt
// "Quantidade de cenas: N" de montar_prompt), todas com falante 'narrador'
// — os projetos de teste não têm personagens (spec enredo-cenas).
let cenas_do_fake = 2

function criar_ollama_fake(): Promise<{ server: Server; url: string }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method !== 'POST' || req.url !== '/api/chat') {
        res.writeHead(404).end()
        return
      }
      let body = ''
      req.on('data', (chunk: string) => { body += chunk })
      req.on('end', () => {
        // projetos-e-cast: o modelo decide a quantidade; o teste a define em `cenas_do_fake`.
        const quantidade = cenas_do_fake
        const cenas = Array.from({ length: quantidade }, (_, i) => ({
          ordem: i + 1,
          descricao: `Descrição da cena ${i + 1} do enredo de teste.`,
          texto_fala: `Fala da cena ${i + 1}, narrada pelo locutor.`,
          falante: 'narrador',
          prompt_visual: 'a quiet scene',
          duracao_s: 5,
        }))
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ message: { role: 'assistant', content: JSON.stringify(resposta_fake_em_fases(body, { ok: true, enredo: 'Enredo de teste narrado.', cenas })) } }))
      })
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({ server, url: `http://127.0.0.1:${port}` })
    })
  })
}

// ffmpeg nunca deve ser chamado pelas rotas de voz: o fake lança se acionado.
const ffmpeg_vedado = async (): Promise<void> => {
  throw new Error('ffmpeg não deve ser chamado nas rotas de voz')
}

let dirA: string
let wsA: string
let dirB: string
let wsB: string
let instA: InstanciaServidor | null = null
let instB: InstanciaServidor | null = null
let baseA = ''
let baseB = ''
let ollama_fake: { server: Server; url: string } | null = null

beforeAll(async () => {
  ollama_fake = await criar_ollama_fake()

  // ── Instância A — motor presente ─────────────────────────────────────────
  dirA = mkdtempSync(path.join(tmpdir(), 'gangoy-f3-rotasA-app-'))
  wsA = mkdtempSync(path.join(tmpdir(), 'gangoy-f3-rotasA-ws-'))
  instA = criar_servidor(
    path.join(dirA, 'teste.sqlite'),
    0,
    fonte_sistema,
    ollama_fake.url,
    'http://127.0.0.1:1', // ComfyUI: nenhuma rota de teste usa
    ffmpeg_vedado,
    {
      sintetizar: async (pedido: PedidoSintese) => {
        writeFileSync(pedido.saida, Buffer.from('RIFF-fake-wav'))
        return { ok: true }
      },
    },
  )
  definir_modelo_de_teste(instA.banco)
  await instA.iniciar()
  baseA = `http://127.0.0.1:${instA.porta}`

  // ── Instância B — motor ausente ──────────────────────────────────────────
  dirB = mkdtempSync(path.join(tmpdir(), 'gangoy-f3-rotasB-app-'))
  wsB = mkdtempSync(path.join(tmpdir(), 'gangoy-f3-rotasB-ws-'))
  instB = criar_servidor(
    path.join(dirB, 'teste.sqlite'),
    0,
    fonte_sistema,
    ollama_fake.url,
    'http://127.0.0.1:1',
    ffmpeg_vedado,
    // Sem síntese falsa nem VoxCPM2 ligado: a síntese real falha em pt-BR.
    {},
  )
  definir_modelo_de_teste(instB.banco)
  await instB.iniciar()
  baseB = `http://127.0.0.1:${instB.porta}`

  // Workspaces explícitos (temp): o áudio grava projetos/<alias>/cena_N/audio.wav
  for (const [base, ws] of [[baseA, wsA], [baseB, wsB]] as const) {
    const res_ws = await fetch(`${base}/api/workspace`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caminho: ws }),
    })
    expect(res_ws.status, 'confirmar workspace').toBe(200)
  }
})

afterAll(() => {
  void instA?.parar()
  void instB?.parar()
  ollama_fake?.server.close()
  for (const dir of [dirA, wsA, dirB, wsB]) {
    try { rmSync(dir, { recursive: true, force: true }) } catch { /* já removido */ }
  }
})

// Projeto via API, SEM enredo (0 cenas no banco).
async function criar_projeto(titulo: string, num_cenas = 2): Promise<{ id: string; alias: string }> {
  const res = await fetch(`${baseA}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo, num_cenas, duracao_cena_s: 5, canal_id: await canal_padrao(baseA), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status, `criar projeto "${titulo}"`).toBe(201)
  return ((await res.json()) as { projeto: { id: string; alias: string } }).projeto
}

describe('F3 T-3.4 — instância A: motor presente', () => {
  it('GET /api/vozes sem o VoxCPM2 ligado: 200 com vozes [] e o aviso dos 8 GB', async () => {
    const res = await fetch(`${baseA}/api/vozes`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ vozes: [], avisos: [AVISO_SEM_PROVEDOR] })
  })

  it('POST /api/voz/:id (2 cenas): 202 com 2 jobs voz:<id>:cena_N; após aguardar, audio.wav nas duas cenas', async () => {
    const projeto = await criar_projeto_com_enredo('Projeto voz tudo')
    const res = await fetch(`${baseA}/api/voz/${projeto.id}`, { method: 'POST' })
    const texto = await res.text()
    expect(res.status, `POST /api/voz deve devolver 202 (corpo: ${texto.slice(0, 160)})`).toBe(202)
    const corpo = JSON.parse(texto) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`voz:${projeto.id}:cena_1`, `voz:${projeto.id}:cena_2`])

    const finais = await aguardar_jobs(instA!, corpo.jobs)
    expect(finais.map((j) => j.status)).toEqual(['concluido', 'concluido'])
    expect(finais.every((j) => j.nome === 'sintetizar_voz' && j.projeto_id === projeto.id)).toBe(true)

    // GET /api/jobs (mesmo Job do SSE) devolve os jobs com as referências certas
    const res_jobs = await fetch(`${baseA}/api/jobs`)
    const jobs = ((await res_jobs.json()) as { jobs: Array<{ nome: string; referencia: string | null }> }).jobs
    for (const ordem of [1, 2]) {
      expect(jobs.filter((j) => j.nome === 'sintetizar_voz' && j.referencia === `voz:${projeto.id}:cena_${ordem}`)).toHaveLength(1)
    }

    // Áudio gravado no workspace (mesma pasta do PNG da F2)
    for (const ordem of [1, 2]) {
      const wav = path.join(wsA, 'projetos', projeto.alias, `cena_${ordem}`, 'audio.wav')
      expect(existsSync(wav), `audio.wav na cena ${ordem}`).toBe(true)
    }
  })

  it('GET /api/voz/:id/estado: sintetizadas → status "concluido" + audio; projeto novo → null + false', async () => {
    const projeto = await criar_projeto_com_enredo('Projeto estado ok')
    const synth = await fetch(`${baseA}/api/voz/${projeto.id}`, { method: 'POST' })
    expect(synth.status).toBe(202)
    await aguardar_jobs(instA!, ((await synth.json()) as RespostaJobs).jobs)

    const res = await fetch(`${baseA}/api/voz/${projeto.id}/estado`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as {
      alias: string
      cenas: Array<{ ordem: number; status: 'pendente' | 'executando' | 'concluido' | 'erro' | null; audio: boolean }>
    }
    expect(corpo.alias).toBe(projeto.alias)
    expect(corpo.cenas.map((c) => c.ordem)).toEqual([1, 2])
    expect(corpo.cenas.every((c) => c.status === 'concluido' && c.audio), 'todas concluídas com áudio').toBe(true)

    // Projeto novo (enredo gerado, sem síntese): status null + audio false
    const novo = await criar_projeto_com_enredo('Projeto estado novo')
    const res_novo = await fetch(`${baseA}/api/voz/${novo.id}/estado`)
    expect(res_novo.status).toBe(200)
    const corpo_novo = (await res_novo.json()) as {
      cenas: Array<{ status: 'pendente' | 'executando' | 'concluido' | 'erro' | null; audio: boolean }>
    }
    expect(corpo_novo.cenas, 'projeto novo → 2 cenas').toHaveLength(2)
    expect(corpo_novo.cenas.every((c) => c.status === null && c.audio === false), 'nada sintetizado ainda').toBe(true)
  })

  it('POST /api/voz/:id/cena/2: 202 com 1 job; cena/99: 400 pt-BR', async () => {
    const projeto = await criar_projeto_com_enredo('Projeto cena única')

    const ok = await fetch(`${baseA}/api/voz/${projeto.id}/cena/2`, { method: 'POST' })
    expect(ok.status, 'sintetizar a cena 2').toBe(202)
    const corpo_ok = (await ok.json()) as RespostaJobs
    expect(corpo_ok.jobs.map((j) => j.referencia)).toEqual([`voz:${projeto.id}:cena_2`])
    await aguardar_jobs(instA!, corpo_ok.jobs)
    expect(existsSync(path.join(wsA, 'projetos', projeto.alias, 'cena_2', 'audio.wav'))).toBe(true)

    const fora = await fetch(`${baseA}/api/voz/${projeto.id}/cena/99`, { method: 'POST' })
    expect(fora.status, 'ordem fora do enredo → 400').toBe(400)
    const corpo_erro = (await fora.json()) as { erro: string }
    expect(corpo_erro.erro, 'mensagem pt-BR').toMatch(/cena/i)

    const letras = await fetch(`${baseA}/api/voz/${projeto.id}/cena/abc`, { method: 'POST' })
    expect(letras.status, 'ordem não numérica → 400').toBe(400)
  })

  it('POST /api/voz/:id sem enredo (0 cenas): 422 pt-BR citando o enredo', async () => {
    const projeto = await criar_projeto('Projeto sem enredo')
    const res = await fetch(`${baseA}/api/voz/${projeto.id}`, { method: 'POST' })
    expect(res.status, 'sem enredo → 422').toBe(422)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.erro, 'erro cita o enredo').toMatch(/enredo/i)
    expect(corpo.sugestao, 'sugestão pt-BR').toBeTruthy()
  })

  it('projeto inexistente: 404 nas três rotas de voz', async () => {
    const estado = await fetch(`${baseA}/api/voz/nao-existe/estado`)
    expect(estado.status).toBe(404)
    const tudo = await fetch(`${baseA}/api/voz/nao-existe`, { method: 'POST' })
    expect(tudo.status).toBe(404)
    const uma = await fetch(`${baseA}/api/voz/nao-existe/cena/1`, { method: 'POST' })
    expect(uma.status).toBe(404)
  })
})

describe('F3 T-3.4 — instância B: motor ausente', () => {
  it('GET /api/vozes: 200 com { vozes: [] } e aviso (nunca 500)', async () => {
    const res = await fetch(`${baseB}/api/vozes`)
    expect(res.status, 'motor ausente → 200').toBe(200)
    const corpo = (await res.json()) as { vozes: unknown[]; avisos: unknown }
    expect(corpo.vozes).toEqual([])
    expect(Array.isArray(corpo.avisos), 'avisos é sempre array').toBe(true)
    expect(corpo.avisos).toEqual([AVISO_SEM_PROVEDOR])
  })

  it('POST /api/voz/:id: 202; o job termina "erro" com mensagem e sugestao pt-BR do VoxCPM2', async () => {
    const projeto = await criar_projeto_com_enredo('Projeto motor fora', 1, baseB)
    const res = await fetch(`${baseB}/api/voz/${projeto.id}`, { method: 'POST' })
    expect(res.status, 'a falha do motor aparece no job, não na resposta').toBe(202)
    const { jobs } = (await res.json()) as RespostaJobs
    const [job] = await aguardar_jobs(instB!, jobs)
    expect(job.status).toBe('erro')
    expect(job.mensagem, 'mensagem pt-BR no registro').toBe('O VoxCPM2 não está instalado nesta máquina.')
    expect(job.sugestao, 'sugestão orienta instalar').toMatch(/Instale o VoxCPM2/)
  })
})

// Projeto via API + enredo via Ollama fake (cenas com falante 'narrador').
async function criar_projeto_com_enredo(titulo: string, num_cenas = 2, base = baseA): Promise<{ id: string; alias: string }> {
  cenas_do_fake = num_cenas
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo, num_cenas, duracao_cena_s: 5, canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status, `criar projeto "${titulo}"`).toBe(201)
  const corpo = (await res.json()) as { projeto: { id: string; alias: string } }
  const enredo = await fetch(`${base}/api/projetos/${corpo.projeto.id}/gerar-enredo`, { method: 'POST' })
  // projetos-e-cast · D-7 · A rota enfileira (202); espera o job do enredo concluir.
  expect(enredo.status, `gerar enredo de "${titulo}"`).toBe(202)
  // episodios-e-documento · 4.4 · espera a cadeia do enredo (plano + episódios).
  const inst_enredo = base === baseB ? instB! : instA!
  const [job] = await aguardar_cadeia_enredo(inst_enredo.executor, inst_enredo.banco, corpo.projeto.id, ((await enredo.json()) as RespostaJobs).jobs[0].id)
  expect(job.status, `enredo de "${titulo}" concluído`).toBe('concluido')
  return corpo.projeto
}

// voz-exclusiva-personagem · 3.1 · Bloqueio de áudio sem voz (spec voz-tts).
describe('voz-exclusiva-personagem 3.1 — áudio bloqueado sem voz de personagem', () => {
  it('Rui sem voz no modo personagens: 409 citando Rui e nenhum job; narrado e depois da voz: 202', async () => {
    const projeto = await criar_projeto_com_enredo('Projeto Rui sem voz')
    const banco = instA!.banco
    banco.prepare("UPDATE projetos SET modo_voz = 'personagens' WHERE id = ?").run(projeto.id)
    criar_personagem(banco, projeto.id, { nome: 'Rui', descricao_visual: 'menino' })
    const jobs_voz = () => listar_jobs(banco).filter((j) => j.projeto_id === projeto.id && j.nome === 'sintetizar_voz')

    for (const url of [`${baseA}/api/voz/${projeto.id}`, `${baseA}/api/voz/${projeto.id}/cena/1`]) {
      const res = await fetch(url, { method: 'POST' })
      expect(res.status, url).toBe(409)
      const corpo = (await res.json()) as { erro: string; sugestao: string }
      expect(corpo.erro).toBe('Falta voz para: Rui.')
      expect(corpo.sugestao).toBe('Crie ou escolha uma voz para cada personagem na etapa Personagens.')
    }
    expect(jobs_voz()).toEqual([])

    banco.prepare("UPDATE projetos SET modo_voz = 'narrado' WHERE id = ?").run(projeto.id)
    const narrado = await fetch(`${baseA}/api/voz/${projeto.id}/cena/1`, { method: 'POST' })
    expect(narrado.status, 'modo narrado não bloqueia').toBe(202)
    await aguardar_jobs(instA!, ((await narrado.json()) as RespostaJobs).jobs)

    banco.prepare("UPDATE projetos SET modo_voz = 'personagens' WHERE id = ?").run(projeto.id)
    banco.prepare("UPDATE personagens SET voz = 'voz_rui' WHERE projeto_id = ? AND nome = 'Rui'").run(projeto.id)
    const liberado = await fetch(`${baseA}/api/voz/${projeto.id}/cena/1`, { method: 'POST' })
    expect(liberado.status, 'Rui com voz').toBe(202)
    await aguardar_jobs(instA!, ((await liberado.json()) as RespostaJobs).jobs)
    expect(jobs_voz()).toHaveLength(2)
  })
})
