// projetos-e-cast · T-5.1 · PATCH /api/personagens/:id (renomear preserva o seed) e o cliente.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { criar_servidor, type InstanciaServidor } from '../backend/servidor'
import { atualizar_personagem } from '../frontend/src/api'

let dir_app: string
let arquivo_banco: string
let inst: InstanciaServidor | null
let base: string
let projeto_id: string

type Resp = { personagem: Record<string, unknown> }

beforeAll(async () => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-editar-'))
  arquivo_banco = path.join(dir_app, 'gangoy.sqlite')
  inst = criar_servidor(arquivo_banco, 0)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: 'Projeto editar', modelo: 'llama3:8b' }),
  })
  projeto_id = ((await res.json()) as { projeto: { id: string } }).projeto.id
})

afterAll(() => {
  void inst?.parar()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* ok */ }
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function criar(corpo: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(`${base}/api/projetos/${projeto_id}/personagens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
  return ((await res.json()) as Resp).personagem
}

function patch(id: string, corpo: unknown): Promise<Response> {
  return fetch(`${base}/api/personagens/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
}

describe('projetos-e-cast T-5.1', () => {
  it('renomear Ana para Bia preserva o seed e troca o falante das cenas', async () => {
    const ana = await criar({ nome: 'Ana', descricao_visual: 'ruiva' })
    const banco = new DatabaseSync(arquivo_banco)
    banco.prepare(
      `INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em)
       VALUES ('c-ed-1', ?, 1, 'd', 't', 'Ana', 's', 1)`,
    ).run(projeto_id)
    const res = await patch(ana.id as string, { nome: 'Bia' })
    expect(res.status).toBe(200)
    const { personagem } = (await res.json()) as Resp
    expect(personagem.nome).toBe('Bia')
    expect(personagem.seed).toBe(ana.seed)
    const cena = banco.prepare(`SELECT falante FROM cenas WHERE id = 'c-ed-1'`).get() as { falante: string }
    banco.close()
    expect(cena.falante).toBe('Bia')
  })

  it('PATCH só com descricao_visual não muda os outros campos', async () => {
    const leo = await criar({ nome: 'Leo', descricao_visual: 'x', genero: 'masculino', voz: 'am_adam' })
    const res = await patch(leo.id as string, { descricao_visual: 'capa vermelha' })
    expect(res.status).toBe(200)
    const { personagem } = (await res.json()) as Resp
    expect(personagem).toEqual({ ...leo, descricao_visual: 'capa vermelha' })
  })

  it('{} e chave desconhecida dão 400 em pt-BR', async () => {
    const p = await criar({ nome: 'Caio' })
    for (const corpo of [{}, { cor: 'azul' }]) {
      const res = await patch(p.id as string, corpo)
      expect(res.status).toBe(400)
      const json = (await res.json()) as { erro: string }
      expect(json.erro).toMatch(/inválid/i)
    }
  })

  it('id inexistente dá 404 em pt-BR', async () => {
    const res = await patch('nao-existe', { nome: 'Z' })
    expect(res.status).toBe(404)
    expect(((await res.json()) as { erro: string }).erro).toMatch(/não encontrado/i)
  })

  it('nome de outro personagem (sem diferenciar caixa) dá 409; o próprio nome é aceito', async () => {
    const a = await criar({ nome: 'Dora' })
    await criar({ nome: 'Edu' })
    const res = await patch(a.id as string, { nome: ' edu ' })
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toMatch(/já existe/i)
    const ok = await patch(a.id as string, { nome: 'DORA' })
    expect(ok.status).toBe(200)
  })

  it('atualizar_personagem envia PATCH /api/personagens/:id e devolve o personagem', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true, status: 200, statusText: '',
      json: async () => ({ personagem: { id: 'p1', nome: 'Bia' } }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    const p = await atualizar_personagem('p1', { nome: 'Bia' })
    expect(p).toEqual({ id: 'p1', nome: 'Bia' })
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:8787/api/personagens/p1',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ nome: 'Bia' }) }),
    )
  })

  it('Ficha em inglês editada: só descricao_visual_en muda', async () => {
    const m = await criar({ nome: 'Mia', descricao_visual: 'capa azul', genero: 'feminino' })
    const res = await patch(m.id as string, { descricao_visual_en: 'red cape' })
    expect(res.status).toBe(200)
    const { personagem } = (await res.json()) as Resp
    expect(personagem.descricao_visual_en).toBe('red cape')
    expect(personagem.descricao_visual).toBe('capa azul')
    expect(personagem.nome).toBe('Mia')
    const vazio = await patch(m.id as string, { descricao_visual_en: '  ' })
    expect(((await vazio.json()) as Resp).personagem.descricao_visual_en).toBeNull()
  })
})
