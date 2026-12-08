// F1 · T-3 · Personagens + rotas de projeto (C-2):
//  - seed_personagem_deterministico: mesmo projeto_id + nome → mesmo hex 64 (funcão pura)
//  - personagem_nome_duplicado_409: POST com nome já usado → 409 pt-BR
//  - listar_personagens_por_projeto: GET devolve os personagens do projeto
//  - obter_personagem_inexistente_404: GET /:id inexistente → 404
//  - GET /api/modelos: devolve { modelos: [] } (array, mesmo vazio)
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../backend/servidor'
import { computar_seed } from '../backend/modulos/personagens'

let dir_app: string
let inst: InstanciaServidor | null
let base: string

beforeAll(async () => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-f1-pers-'))
  inst = criar_servidor(path.join(dir_app, 'gangoy.sqlite'), 0)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterAll(() => {
  void inst?.parar()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch {}
})

async function criar_projeto(titulo = 'Projeto teste'): Promise<string> {
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo, modelo: 'llama3:8b' }),
  })
  expect(res.status, 'criar_projeto: POST /api/projetos deve devolver 201').toBe(201)
  const corpo = (await res.json()) as { projeto: { id: string } }
  return corpo.projeto.id
}

async function criar_personagem(projeto_id: string, nome: string, desc = 'Visual'): Promise<Response> {
  return fetch(`${base}/api/projetos/${projeto_id}/personagens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nome, descricao_visual: desc }),
  })
}

describe('F1 T-3 — personagens (C-2)', () => {
  it('seed_personagem_deterministico: mesmo projeto_id + nome → mesmo hash hex 64; nomes dif → seeds dif', () => {
    const seed_a = computar_seed('projeto-id-xyz', 'Ana')
    const seed_b = computar_seed('projeto-id-xyz', 'Ana')
    const seed_c = computar_seed('projeto-id-xyz', 'Bruno')
    const seed_d = computar_seed('outro-projeto', 'Ana')

    expect(seed_a).toEqual(seed_b)       // mesmo input → mesmo output
    expect(seed_a).toHaveLength(64)       // SHA-256 hex = 64 chars
    expect(seed_a).not.toEqual(seed_c)   // nome diferente → seed diferente
    expect(seed_a).not.toEqual(seed_d)   // projeto diferente → seed diferente
  })

  it('personagem_nome_duplicado_409: segundo POST com mesmo nome → 409 pt-BR', async () => {
    const projeto_id = await criar_projeto()

    const primeira = await criar_personagem(projeto_id, 'Ana', 'Garota ruiva')
    expect(primeira.status).toBe(201)
    const corpo1 = (await primeira.json()) as { personagem: { id: string; seed: string } }
    expect(corpo1.personagem.seed).toHaveLength(64)

    const segunda = await criar_personagem(projeto_id, 'Ana', 'Outra descrição')
    expect(segunda.status, 'duplicado deve devolver 409').toBe(409)
    const corpo2 = (await segunda.json()) as { erro: string }
    expect(corpo2.erro).toBeTruthy()
  })

  it('listar_personagens_por_projeto: GET /api/projetos/:id/personagens devolve a lista', async () => {
    const projeto_id = await criar_projeto('Projeto com cast')
    await criar_personagem(projeto_id, 'Alice', 'Visual Alice')
    await criar_personagem(projeto_id, 'Bruno', 'Visual Bruno')

    const res = await fetch(`${base}/api/projetos/${projeto_id}/personagens`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { personagens: Array<{ nome: string; seed: string }> }
    expect(corpo.personagens.length).toBe(2)
    const nomes = corpo.personagens.map((p) => p.nome)
    expect(nomes).toContain('Alice')
    expect(nomes).toContain('Bruno')
    for (const p of corpo.personagens) {
      expect(p.seed).toHaveLength(64)
    }
  })

  it('obter_personagem_inexistente_404: GET /personagens/:id inexistente → 404', async () => {
    const projeto_id = await criar_projeto('Projeto sem personagens')
    const res = await fetch(`${base}/api/projetos/${projeto_id}/personagens/id-inexistente`)
    expect(res.status).toBe(404)
  })
})

describe('F1 T-3 — GET /api/modelos', () => {
  it('GET /api/modelos: 200 com array (vazio se Ollama não responde)', async () => {
    const res = await fetch(`${base}/api/modelos`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { modelos: Array<{ nome: string }> }
    expect(Array.isArray(corpo.modelos)).toBe(true)
  })
})
