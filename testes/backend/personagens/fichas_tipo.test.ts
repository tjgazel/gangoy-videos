// roteiro-e-objetos · 1.1 · Fichas com tipo (personagem, objeto, cenário).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { so_personagens, type Personagem } from '../../../backend/personagens/personagens'
import { canal_padrao } from '../../apoio/canal_padrao'

let dir_app: string
let inst: InstanciaServidor | null
let base: string
let projeto_id: string

beforeAll(async () => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-tipo-'))
  inst = criar_servidor(path.join(dir_app, 'gangoy.sqlite'), 0)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: 'Projeto tipo', canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
  })
  projeto_id = ((await res.json()) as { projeto: { id: string } }).projeto.id
})

afterAll(() => {
  void inst?.parar()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* ok */ }
})

function postar(corpo: unknown): Promise<Response> {
  return fetch(`${base}/api/projetos/${projeto_id}/personagens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
}

describe('roteiro-e-objetos 1.1', () => {
  it('Fichas antigas viram personagem (padrão, gênero e voz intactos)', async () => {
    const res = await postar({ nome: 'Antiga', genero: 'feminino', voz: 'af_bella' })
    expect(res.status).toBe(201)
    const { personagem } = (await res.json()) as { personagem: Record<string, unknown> }
    expect(personagem.tipo).toBe('personagem')
    expect(personagem.genero).toBe('feminino')
    expect(personagem.voz).toBe('af_bella')
  })

  it('Criar objeto pela API: sem gênero nem voz', async () => {
    const res = await postar({ nome: 'Espada', tipo: 'objeto', descricao_visual: 'uma espada' })
    expect(res.status).toBe(201)
    const { personagem } = (await res.json()) as { personagem: Record<string, unknown> }
    expect(personagem.tipo).toBe('objeto')
    expect(personagem.genero).toBeNull()
    expect(personagem.voz).toBeNull()
  })

  it('Nome repetido entre tipos dá 409 citando o nome', async () => {
    expect((await postar({ nome: 'Léo' })).status).toBe(201)
    const res = await postar({ nome: 'Léo', tipo: 'cenario' })
    expect(res.status).toBe(409)
    expect(JSON.stringify(await res.json())).toContain('Léo')
  })

  it('so_personagens filtra por tipo', () => {
    const lista = [{ tipo: 'personagem' }, { tipo: 'objeto' }, { tipo: 'cenario' }] as Personagem[]
    expect(so_personagens(lista)).toHaveLength(1)
  })
})
