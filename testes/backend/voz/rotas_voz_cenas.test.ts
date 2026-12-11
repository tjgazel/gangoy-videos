// voz-e-montagem-na-tela · 1.1 · POST /api/voz/:id aceita { cenas?: number[] } (D3).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import type { PedidoSintese } from '../../../backend/voz/servico_tts'
import { aguardar_jobs, type RespostaJobs } from '../../apoio/aguardar_jobs'
import { aguardar_cadeia_enredo, definir_modelo_de_teste, resposta_fake_em_fases } from '../../apoio/auxiliar_enredo'
import { canal_padrao } from '../../apoio/canal_padrao'

// Fake Ollama: devolve um enredo válido com N cenas (N lido do prompt
// "Quantidade de cenas: N" de montar_prompt), todas com falante 'narrador'
// — os projetos de teste não têm personagens (spec enredo-cenas).
let cenas_do_fake = 2
// Ordens que o fake devolve como cena só visual (texto_fala vazio).
let ordens_sem_fala: number[] = []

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
          texto_fala: ordens_sem_fala.includes(i + 1) ? '' : `Fala da cena ${i + 1}, narrada pelo locutor.`,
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
let instA: InstanciaServidor | null = null
let baseA = ''
let ollama_fake: { server: Server; url: string } | null = null

beforeAll(async () => {
  ollama_fake = await criar_ollama_fake()

  // ── Instância A — motor presente ─────────────────────────────────────────
  dirA = mkdtempSync(path.join(tmpdir(), 'gangoy-f3-rotasCenas-app-'))
  wsA = mkdtempSync(path.join(tmpdir(), 'gangoy-f3-rotasCenas-ws-'))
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

  // Workspaces explícitos (temp): o áudio grava projetos/<alias>/cena_N/audio.wav
  for (const [base, ws] of [[baseA, wsA]] as const) {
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
  ollama_fake?.server.close()
  for (const dir of [dirA, wsA]) {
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
  const inst_enredo = instA!
  const [job] = await aguardar_cadeia_enredo(inst_enredo.executor, inst_enredo.banco, corpo.projeto.id, ((await enredo.json()) as RespostaJobs).jobs[0].id)
  expect(job.status, `enredo de "${titulo}" concluído`).toBe('concluido')
  return corpo.projeto
}

const postar = (id: string, corpo?: unknown) =>
  fetch(`${baseA}/api/voz/${id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })

async function contar_jobs_voz(id: string): Promise<number> {
  const res = await fetch(`${baseA}/api/jobs`)
  const jobs = ((await res.json()) as { jobs: Array<{ nome: string; referencia: string | null }> }).jobs
  return jobs.filter((j) => j.nome === 'sintetizar_voz' && j.referencia?.startsWith(`voz:${id}:`)).length
}

describe('voz-e-montagem-na-tela 1.1 — síntese de cenas selecionadas', () => {
  it('sintetiza_so_cenas_pedidas', async () => {
    const projeto = await criar_projeto_com_enredo('Voz só cena 2', 3)
    const res = await postar(projeto.id, { cenas: [2] })
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`voz:${projeto.id}:cena_2`])
    await aguardar_jobs(instA!, corpo.jobs)
    expect(existsSync(path.join(wsA, 'projetos', projeto.alias, 'cena_2', 'audio.wav'))).toBe(true)
    expect(existsSync(path.join(wsA, 'projetos', projeto.alias, 'cena_1', 'audio.wav'))).toBe(false)
  })

  it('cena_inexistente_400', async () => {
    const projeto = await criar_projeto_com_enredo('Voz cena inexistente', 3)
    const res = await postar(projeto.id, { cenas: [9] })
    expect(res.status).toBe(400)
    const corpo = (await res.json()) as { erro: string }
    expect(corpo.erro).toMatch(/Cena 9/)
    expect(await contar_jobs_voz(projeto.id)).toBe(0)
  })

  it('corpo inválido (cenas fora do esquema) → 400 sem job', async () => {
    const projeto = await criar_projeto_com_enredo('Voz corpo inválido', 3)
    expect((await postar(projeto.id, { cenas: [0] })).status).toBe(400)
    expect((await postar(projeto.id, { cenas: 'x' })).status).toBe(400)
    expect(await contar_jobs_voz(projeto.id)).toBe(0)
  })

  it('sem corpo → 3 jobs (todas as cenas)', async () => {
    const projeto = await criar_projeto_com_enredo('Voz sem corpo', 3)
    const res = await postar(projeto.id)
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs).toHaveLength(3)
    await aguardar_jobs(instA!, corpo.jobs)
  })
})

describe('projetos-e-cast — cena sem fala na rota de voz', () => {
  it('sem corpo: enfileira só as cenas com fala', async () => {
    ordens_sem_fala = [2]
    try {
      const projeto = await criar_projeto_com_enredo('Voz sem corpo com silêncio', 3)
      const res = await postar(projeto.id)
      expect(res.status).toBe(202)
      const corpo = (await res.json()) as RespostaJobs
      expect(corpo.jobs.map((j) => j.referencia)).toEqual([`voz:${projeto.id}:cena_1`, `voz:${projeto.id}:cena_3`])
      await aguardar_jobs(instA!, corpo.jobs)
    } finally {
      ordens_sem_fala = []
    }
  })

  it('cena sem fala pedida em { cenas } → 400 pt-BR sem criar job (mesmo com outras válidas)', async () => {
    ordens_sem_fala = [2]
    try {
      const projeto = await criar_projeto_com_enredo('Voz pede cena muda', 3)
      for (const cenas of [[2], [1, 2]]) {
        const res = await postar(projeto.id, { cenas })
        expect(res.status).toBe(400)
        expect(((await res.json()) as { erro: string }).erro).toBe('A cena 2 não tem fala para sintetizar.')
      }
      expect(await contar_jobs_voz(projeto.id)).toBe(0)
    } finally {
      ordens_sem_fala = []
    }
  })
})

describe('voz-e-montagem-na-tela 1.2 — atualizado_em no estado de voz', () => {
  it('estado_traz_atualizado_em', async () => {
    const projeto = await criar_projeto_com_enredo('Voz atualizado_em', 2)
    const res_sint = await postar(projeto.id, { cenas: [1] })
    await aguardar_jobs(instA!, ((await res_sint.json()) as RespostaJobs).jobs)
    const wav = path.join(wsA, 'projetos', projeto.alias, 'cena_1', 'audio.wav')
    const res = await fetch(`${baseA}/api/voz/${projeto.id}/estado`)
    const corpo = (await res.json()) as { cenas: Array<{ ordem: number; atualizado_em: string | null }> }
    expect(corpo.cenas[0].atualizado_em).toBe(statSync(wav).mtime.toISOString())
    expect(corpo.cenas[1].atualizado_em).toBeNull()
  })
})
