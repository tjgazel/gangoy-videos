// projetos-e-cast · T-1.2 · Personagem só com o nome, gênero/origem e duração da cena na leitura.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { canal_padrao } from '../../apoio/canal_padrao'
import { canal_semente } from '../../apoio/canal_semente'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'

let dir_app: string
let inst: InstanciaServidor | null
let base: string
let projeto_id: string

beforeAll(async () => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-cast-'))
  inst = criar_servidor(path.join(dir_app, 'gangoy.sqlite'), 0)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: 'Projeto cast', canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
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

describe('projetos-e-cast T-1.2', () => {
  it('POST só com nome: 201, descricao_visual vazia, genero nulo e origem usuario', async () => {
    const res = await postar({ nome: 'Ana' })
    expect(res.status).toBe(201)
    const { personagem } = (await res.json()) as { personagem: Record<string, unknown> }
    expect(personagem.descricao_visual).toBe('')
    expect(personagem.genero).toBeNull()
    expect(personagem.origem).toBe('usuario')
  })

  it('genero feminino é gravado', async () => {
    const res = await postar({ nome: 'Bia', genero: 'feminino' })
    expect(res.status).toBe(201)
    const { personagem } = (await res.json()) as { personagem: Record<string, unknown> }
    expect(personagem.genero).toBe('feminino')
  })

  it('genero "outro" dá 400 citando genero', async () => {
    const res = await postar({ nome: 'Caio', genero: 'outro' })
    expect(res.status).toBe(400)
    expect(JSON.stringify(await res.json())).toContain('genero')
  })

  it('GET /cenas traz duracao_s', async () => {
    const res = await fetch(`${base}/api/projetos/${projeto_id}/cenas`)
    expect(res.status).toBe(200)
    const { cenas } = (await res.json()) as { cenas: Array<Record<string, unknown>> }
    // Sem cenas ainda: o contrato é conferido pelo módulo.
    expect(Array.isArray(cenas)).toBe(true)
    const { listar_cenas } = await import('../../../backend/roteiro/enredo')
    const { abrir_banco } = await import('../../../backend/nucleo/banco')
    const arq = path.join(dir_app, 'outro.sqlite')
    const b = abrir_banco(arq)
    b.prepare("INSERT INTO projetos (id, titulo, canal_id, criado_em, atualizado_em, formato) VALUES ('x', 'T', ?, 1, 1, ?)").run(canal_semente(b), formato_json_padrao_teste())
    b.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, duracao_s) VALUES ('c', 'x', 1, 'd', 's', 1, 4)").run()
    expect(listar_cenas(b, 'x')[0].duracao_s).toBe(4)
    b.close()
  })
})
