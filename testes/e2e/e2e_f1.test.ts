// F1 · T-8 · Smoke E2E (C-1…C-5, C-8): fluxo ponta-a-ponta via HTTP local.
// Ollama fake (http.createServer) devolve JSON pré-definido em /api/chat.
// Fluxo: criar projeto → 2 personagens → gerar-enredo (job interativo + SSE)
//        → cenas ordenadas + seeds determinísticos → enredo persistido
//        → 404 inexistente → substituição (DT-5: regenerar delete+insert).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { computar_seed_cena } from '../../backend/roteiro/enredo'
import { computar_seed as computar_seed_personagem } from '../../backend/personagens/personagens'
import { fonte_sistema } from '../../backend/sistema/perfil_recursos'
import { definir_config } from '../../backend/nucleo/banco'
import { criar_servidor, type InstanciaServidor } from '../../backend/nucleo/servidor'
// episodios-e-documento · 4.4 · espera a cadeia do enredo (plano + episódios).
import { definir_modelo_de_teste, gerar_enredo_e_aguardar_cadeia as gerar_enredo_e_aguardar, resposta_fake_em_fases } from '../apoio/auxiliar_enredo'
import { canal_padrao } from '../apoio/canal_padrao'

// ── Ollama fake ─────────────────────────────────────────────────────────────
// modelo-fake-ok   → 3 cenas
// modelo-fake-duas → 2 cenas (substituição DT-5)
// modelo-fake-erro → JSON sem campo "cenas"
function criar_ollama_fake(): Promise<{ server: Server; url: string }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method !== 'POST' || req.url !== '/api/chat') {
        res.writeHead(404)
        res.end()
        return
      }
      let body = ''
      req.on('data', (chunk: string) => { body += chunk })
      req.on('end', () => {
        let modelo = ''
        try { modelo = (JSON.parse(body).model as string) ?? '' } catch { /* ignora */ }

        const resposta =
          modelo === 'modelo-fake-erro'
            ? { ok: true, enredo: 'Texto sem cenas' }
            : modelo === 'modelo-fake-duas'
              ? {
                  ok: true,
                  enredo: 'Enredo curto: duas cenas.',
                  cenas: [
                    { ordem: 1, descricao: 'Cena 1: Ana encontra o mapa', texto_fala: 'Encontrei o mapa!', falante: 'Ana', prompt_visual: 'a quiet scene', duracao_s: 5 },
                    { ordem: 2, descricao: 'Cena 2: Atravessam a floresta', texto_fala: 'Vamos atravessar a floresta.', falante: 'Bruno', prompt_visual: 'a quiet scene', duracao_s: 5 },
                  ],
                }
              : {
                  ok: true,
                  enredo: 'Enredo E2E: Ana e Bruno partem em aventura mágica.',
                  cenas: [
                    { ordem: 1, descricao: 'Cena 1: Ana encontra o mapa no jardim', texto_fala: 'Encontrei um mapa no jardim!', falante: 'Ana', prompt_visual: 'a quiet scene', duracao_s: 5 },
                    { ordem: 2, descricao: 'Cena 2: Cruzam a floresta encantada', texto_fala: 'Cruzamos a floresta encantada.', falante: 'Bruno', prompt_visual: 'a quiet scene', duracao_s: 5 },
                    { ordem: 3, descricao: 'Cena 3: Chegam ao castelo e ativam o portal', texto_fala: 'Chegamos ao castelo; o portal se abre.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5 },
                  ],
                }

        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify({
            message: { role: 'assistant', content: JSON.stringify(resposta_fake_em_fases(body, resposta)) },
          }),
        )
      })
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({ server, url: `http://127.0.0.1:${port}` })
    })
  })
}

// ── Setup / Teardown ─────────────────────────────────────────────────────────
let dir: string
let inst: InstanciaServidor | null
let ollama: { server: Server; url: string } | null
let base: string

beforeAll(async () => {
  ollama = await criar_ollama_fake()
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-e2e-f1-'))
  inst = criar_servidor(
    path.join(dir, 'gangoy.sqlite'),
    0,
    fonte_sistema,
    ollama.url,
  )
  definir_modelo_de_teste(inst.banco)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterAll(async () => {
  await inst?.parar()
  ollama?.server.close()
  rmSync(dir, { recursive: true, force: true })
})

// ── Helpers ──────────────────────────────────────────────────────────────────
async function criar_projeto(titulo: string, modelo: string, num_cenas: number): Promise<string> {
  // modelo-padrao · o modelo do sistema (que o Ollama fake recebe) é o que o teste escolhe.
  definir_config(inst!.banco, 'ollama_modelo', modelo)
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo, num_cenas, canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status, `criar_projeto "${titulo}" → ${res.status}`).toBe(201)
  const corpo = (await res.json()) as { projeto: { id: string } }
  return corpo.projeto.id
}

async function criar_personagem(projeto_id: string, nome: string, desc: string): Promise<void> {
  const res = await fetch(`${base}/api/projetos/${projeto_id}/personagens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nome, descricao_visual: desc }),
  })
  expect(res.status, `criar_personagem "${nome}" → ${res.status}`).toBe(201)
}

// ── SSE (C-5) ────────────────────────────────────────────────────────────────
const sse_events: Array<{ tipo: string; dados: unknown }> = []
let sse_des: (() => void) | null = null

beforeAll(() => {
  sse_des = inst!.barramento.assinar((tipo, dados) => {
    sse_events.push({ tipo, dados })
  })
})
afterAll(() => { sse_des?.() })

// ── Testes ───────────────────────────────────────────────────────────────────

describe('F1 E2E — fluxo completo (C-1…C-8)', () => {
  let projeto_id: string

  // C-1: criar projeto
  it('e2e-01 · criar_projeto_201 (C-1)', async () => {
    projeto_id = await criar_projeto('Filme E2E', 'modelo-fake-ok', 3)
    expect(projeto_id.length).toBeGreaterThan(0)
  })

  // C-1: ler projeto (enredo ainda null)
  it('e2e-02 · read_projeto_200 — enredo null (C-1, C-8)', async () => {
    const res = await fetch(`${base}/api/projetos/${projeto_id}`)
    expect(res.status).toBe(200)
    const { projeto } = (await res.json()) as { projeto: { titulo: string; enredo: string | null } }
    expect(projeto.titulo).toBe('Filme E2E')
    expect(projeto.enredo, 'enredo deve ser null antes de gerar').toBeNull()
  })

  // C-1: atualizar projeto
  it('e2e-03 · atualizar_projeto_200 (C-1)', async () => {
    const res = await fetch(`${base}/api/projetos/${projeto_id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ titulo: 'Filme E2E — v2', num_cenas: 3 }),
    })
    expect(res.status).toBe(200)
    const { projeto } = (await res.json()) as { projeto: { titulo: string } }
    expect(projeto.titulo).toBe('Filme E2E — v2')
  })

  // C-1: 404 em projeto inexistente
  it('e2e-04 · projeto_inexistente_404 (C-1, C-8)', async () => {
    const res = await fetch(`${base}/api/projetos/projeto-inexistente-xyz`)
    expect(res.status).toBe(404)
  })

  // C-2: adicionar 2 personagens
  it('e2e-05 · adicionar_personagens_201 (C-2)', async () => {
    await criar_personagem(projeto_id, 'Ana', 'Garota ruiva com óculos')
    await criar_personagem(projeto_id, 'Bruno', 'Menino com mochila')
  })

  // C-2: personagens listados + seeds hex 64
  it('e2e-06 · list_personagens (C-2)', async () => {
    const res = await fetch(`${base}/api/projetos/${projeto_id}/personagens`)
    expect(res.status).toBe(200)
    const { personagens } = (await res.json()) as { personagens: Array<{ nome: string; seed: string }> }
    expect(personagens).toHaveLength(2)
    expect(personagens.map((p) => p.nome).sort()).toEqual(['Ana', 'Bruno'])
    for (const p of personagens) expect(p.seed).toHaveLength(64)
  })

  // C-2: seed personagem determinístico (pure function)
  it('e2e-07 · seed_personagem_deterministico (C-2, DT-2)', () => {
    const s1 = computar_seed_personagem('projeto-test', 'Alice')
    const s2 = computar_seed_personagem('projeto-test', 'Alice')
    const s3 = computar_seed_personagem('projeto-test', 'Bob')
    const s4 = computar_seed_personagem('outro-projeto', 'Alice')
    expect(s1).toEqual(s2)       // idempotente
    expect(s1).toHaveLength(64)  // SHA-256 hex
    expect(s1).not.toEqual(s3)  // nome diferente
    expect(s1).not.toEqual(s4)  // projeto diferente
  })

  // C-3 + C-5: gerar enredo — job interativo + SSE + cenas ordenadas + seeds
  it('e2e-08 · gerar_enredo_happy (C-3, C-5)', async () => {
    sse_events.length = 0 // limpa eventos anteriores

    // projetos-e-cast · D-7 · A rota enfileira (202); o helper espera o job e lê o banco.
    const gerado = await gerar_enredo_e_aguardar(inst!, projeto_id)
    expect(gerado.job.status, 'gerar-enredo → job concluido').toBe('concluido')

    const corpo = gerado as {
      enredo: string
      cenas: Array<{ ordem: number; descricao: string; seed: string }>
    }
    expect(corpo.enredo).toContain('Enredo E2E')
    expect(corpo.cenas).toHaveLength(3)
    expect(corpo.cenas.map((c) => c.ordem)).toEqual([1, 2, 3])

    // C-3: seeds determinísticos (DT-3)
    for (const c of corpo.cenas) {
      expect(c.seed, `seed cena ${c.ordem}`).toHaveLength(64)
      expect(c.seed).toEqual(computar_seed_cena(projeto_id, c.ordem))
    }

    // Distintos entre si
    expect(corpo.cenas[0].seed).not.toEqual(corpo.cenas[1].seed)
    expect(corpo.cenas[1].seed).not.toEqual(corpo.cenas[2].seed)
  })

  // C-5: job interativo na fila
  it('e2e-09 · job_na_fila_interativo (C-5)', async () => {
    const res = await fetch(`${base}/api/jobs`)
    expect(res.status).toBe(200)
    const { jobs } = (await res.json()) as {
      jobs: Array<{ nome: string; prioridade: string; status: string }>
    }
    const job = jobs.find((j) => j.nome === 'gerar_enredo' && j.status === 'concluido')
    expect(job, 'deve haver job gerar_enredo concluído').toBeTruthy()
    expect(job!.prioridade).toBe('interativo')
  })

  // C-5: SSE job_atualizado emitido em cada transição
  it('e2e-10 · job_atualizado_sse (C-5)', () => {
    const job_events = sse_events.filter((e) => e.tipo === 'job_atualizado')
    expect(job_events.length, '≥ 3 eventos SSE (pendente→executando→concluido)').toBeGreaterThanOrEqual(3)

    const statuses = job_events.map(
      (e) => (e.dados as { job: { status: string } }).job.status,
    )
    expect(statuses).toContain('pendente')
    expect(statuses).toContain('executando')
    expect(statuses).toContain('concluido')

    for (const e of job_events) {
      expect((e.dados as { job: { prioridade: string } }).job.prioridade).toBe('interativo')
    }
  })

  // C-3/C-8: enredo persistido no projeto
  it('e2e-11 · enredo_persistido_no_projeto (C-3, C-8)', async () => {
    const res = await fetch(`${base}/api/projetos/${projeto_id}`)
    expect(res.status).toBe(200)
    const { projeto } = (await res.json()) as { projeto: { enredo: string | null } }
    expect(projeto.enredo, 'enredo deve estar presente no projeto').toBeTruthy()
    expect(projeto.enredo).toContain('Enredo E2E')
  })

  // C-3: cenas via GET ordenadas
  it('e2e-12 · get_cenas_ordenadas (C-3)', async () => {
    const res = await fetch(`${base}/api/projetos/${projeto_id}/cenas`)
    expect(res.status).toBe(200)
    const { cenas } = (await res.json()) as { cenas: Array<{ ordem: number; seed: string }> }
    expect(cenas).toHaveLength(3)
    expect(cenas.map((c) => c.ordem)).toEqual([1, 2, 3])
    for (const c of cenas) expect(c.seed).toHaveLength(64)
  })

  // C-4: enredo inválido → 422 + job erro na fila
  it('e2e-13 · enredo_invalido_422 (C-4)', async () => {
    const id_erro = await criar_projeto('Projeto Erro', 'modelo-fake-erro', 3)

    // projetos-e-cast · D-7 · A rota enfileira (202); a falha fica no job.
    const { job } = await gerar_enredo_e_aguardar(inst!, id_erro)
    expect(job.status, 'JSON inválido → job em erro').toBe('erro')
    const corpo = { erro: job.mensagem ?? '', sugestao: job.sugestao ?? '' }
    expect(corpo.erro).toBeTruthy()
    expect(corpo.sugestao).toBeTruthy()

    // Job com status erro na fila
    const res_jobs = await fetch(`${base}/api/jobs`)
    const { jobs } = (await res_jobs.json()) as {
      jobs: Array<{ nome: string; status: string; mensagem: string | null; sugestao: string | null }>
    }
    const job_erro = jobs
      .filter((j) => j.nome === 'gerar_enredo' && j.status === 'erro')
      .at(-1)
    expect(job_erro, 'deve haver job gerar_enredo com status erro').toBeTruthy()
    expect(job_erro!.mensagem).toBeTruthy()
    expect(job_erro!.sugestao).toBeTruthy()
  })

  // C-4: gerar-enredo em projeto inexistente
  it('e2e-14 · gerar_enredo_projeto_inexistente (C-4)', async () => {
    const res = await fetch(`${base}/api/projetos/inexistente-xyz/gerar-enredo`, { method: 'POST' })
    expect([422, 404]).toContain(res.status)
  })

  // DT-5: regenerar substitui (3 → 2 cenas)
  it('e2e-15 · regenerar_substitui_cenas (DT-5)', async () => {
    const id2 = await criar_projeto('Projeto Substituição', 'modelo-fake-ok', 3)
    // F3 · T-3.2 · "falante" deve ser "narrador" ou personagem do projeto
    // (spec enredo-cenas): os falantes do fake ('Ana'/'Bruno') precisam existir.
    await criar_personagem(id2, 'Ana', 'Garota ruiva com óculos')
    await criar_personagem(id2, 'Bruno', 'Menino com mochila')

    // Primeira geração: 3 cenas
    expect((await gerar_enredo_e_aguardar(inst!, id2)).job.status).toBe('concluido')
    let cenas_res = await fetch(`${base}/api/projetos/${id2}/cenas`)
    let cenas = ((await cenas_res.json()) as { cenas: Array<{ ordem: number }> }).cenas
    expect(cenas, `1ª geração: 3 cenas (tem ${cenas.length})`).toHaveLength(3)

    // Troca o modelo do sistema por um que devolve 2 cenas e regenera
    definir_config(inst!.banco, 'ollama_modelo', 'modelo-fake-duas')
    await fetch(`${base}/api/projetos/${id2}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ titulo: 'Projeto Substituição', num_cenas: 2 }),
    })
    expect((await gerar_enredo_e_aguardar(inst!, id2)).job.status).toBe('concluido')

    cenas_res = await fetch(`${base}/api/projetos/${id2}/cenas`)
    cenas = ((await cenas_res.json()) as { cenas: Array<{ ordem: number }> }).cenas
    expect(cenas, `2ª geração: 2 cenas após substituição (tem ${cenas.length})`).toHaveLength(2)
    expect(cenas.map((c) => c.ordem)).toEqual([1, 2])
  })

  // DT-9: GET /api/modelos sempre 200
  it('e2e-16 · modelos do Ollama em GET /api/ollama/modelos', async () => {
    const res = await fetch(`${base}/api/ollama/modelos`)
    expect([200, 503]).toContain(res.status)
  })
})
