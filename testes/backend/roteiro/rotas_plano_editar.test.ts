// resumo-geral-aprovado · 1.4 · PUT /api/projetos/:id/plano (editar o plano antes/depois de aprovar).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { canal_padrao } from '../../apoio/canal_padrao'

const TOKEN = 'token-de-teste'
let dir: string
let inst: InstanciaServidor
let base: string
let id: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-planoed-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    seguranca: { token: TOKEN, origens: [] },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Gangoy-Token': TOKEN },
    body: JSON.stringify({ titulo: 'Projeto Plano', num_cenas: 6, canal_id: await canal_padrao(base, { 'X-Gangoy-Token': TOKEN }), formato_id: 'pronto:ficcao' }),
  })
  id = ((await res.json()) as { projeto: { id: string } }).projeto.id
  inst.banco.prepare('UPDATE projetos SET enredo = ? WHERE id = ?').run('Enredo antigo', id)
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

function plano(n: number, documento = false): void {
  for (let i = 1; i <= n; i++) {
    inst.banco
      .prepare('INSERT INTO episodios (projeto_id, numero, titulo, resumo, blocos, texto_fonte) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, i, `Ep ${i}`, `Resumo ${i}`, documento ? '[]' : JSON.stringify([`m${i}a`, `m${i}b`]), documento ? `Texto ${i}` : null)
  }
}

function cenas(...episodios: number[]): void {
  episodios.forEach((ep, i) => {
    inst.banco
      .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, texto_fala, falante, duracao_s, seed, criado_em, episodio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), id, i + 1, `Cena ${i + 1}`, 'visual', 'fala', 'narrador', 4, 1, 1, ep)
  })
}

function aprovar(): void {
  inst.banco.prepare('UPDATE projetos SET plano_aprovado_em = ? WHERE id = ?').run(Date.now(), id)
}

function salvar(corpo: unknown, proj = id): Promise<Response> {
  return fetch(`${base}/api/projetos/${proj}/plano`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Gangoy-Token': TOKEN },
    body: JSON.stringify(corpo),
  })
}

interface Linha { numero: number; titulo: string; resumo: string; blocos: string | null; texto_fonte: string | null }
function tabela(): Linha[] {
  return inst.banco.prepare('SELECT numero, titulo, resumo, blocos, texto_fonte FROM episodios WHERE projeto_id = ? ORDER BY numero').all(id) as unknown as Linha[]
}
function enredo(): string {
  return (inst.banco.prepare('SELECT enredo FROM projetos WHERE id = ?').get(id) as { enredo: string }).enredo
}
function eps_simples(n: number): Array<{ numero: number; titulo: string; resumo: string; momentos: string[] }> {
  return Array.from({ length: n }, (_, i) => ({ numero: i + 1, titulo: `T${i + 1}`, resumo: 'r', momentos: ['a'] }))
}

describe('resumo-geral-aprovado 1.4 — PUT /plano', () => {
  it('editar e retomar depois: enredo e título novos, o resto igual', async () => {
    plano(3, true)
    aprovar()
    const antes = tabela()
    const res = await salvar({
      enredo: 'Enredo novo',
      episodios: [1, 2, 3].map((n) => ({ numero: n, titulo: n === 2 ? '  Título novo ' : `Ep ${n}`, resumo: `Resumo ${n}` })),
    })
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { episodios: Array<{ numero: number; titulo: string }> }
    expect(corpo.episodios.map((e) => e.titulo)).toEqual(['Ep 1', 'Título novo', 'Ep 3'])
    const get = (await (await fetch(`${base}/api/projetos/${id}/episodios`, { headers: { 'X-Gangoy-Token': TOKEN } })).json()) as { episodios: Array<{ titulo: string }> }
    expect(get.episodios[1].titulo).toBe('Título novo')
    expect(enredo()).toBe('Enredo novo')
    const depois = tabela()
    expect(depois[0]).toEqual(antes[0])
    expect(depois[2]).toEqual(antes[2])
    expect(depois[1]).toEqual({ ...antes[1], titulo: 'Título novo' })
  })

  it('acrescentar e remover episódio sem documento e sem aprovação', async () => {
    plano(3)
    const eps = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ numero: 99 - i, titulo: `N${i + 1}`, resumo: `R${i + 1}`, momentos: [`x${i + 1}`, `y${i + 1}`] }))
    let res = await salvar({ enredo: 'E', episodios: eps(4) })
    expect(res.status).toBe(200)
    let t = tabela()
    expect(t.map((l) => l.numero)).toEqual([1, 2, 3, 4])
    expect(t[3]).toMatchObject({ titulo: 'N4', resumo: 'R4', blocos: JSON.stringify(['x4', 'y4']) })
    res = await salvar({ enredo: 'E', episodios: eps(2) })
    expect(res.status).toBe(200)
    t = tabela()
    expect(t.map((l) => l.numero)).toEqual([1, 2])
    expect(t[1].blocos).toBe(JSON.stringify(['x2', 'y2']))
  })

  it('lista nova sem momentos: 400 e nada muda', async () => {
    plano(2)
    const res = await salvar({ enredo: 'E', episodios: [1, 2, 3].map((n) => ({ numero: n, titulo: `T${n}`, resumo: 'r' })) })
    expect(res.status).toBe(400)
    expect(tabela()).toHaveLength(2)
  })

  it('lista fixa com documento: um episódio a mais dá 409', async () => {
    plano(2, true)
    const antes = tabela()
    const res = await salvar({ enredo: 'E', episodios: eps_simples(3) })
    expect(res.status).toBe(409)
    expect(tabela()).toEqual(antes)
    expect(enredo()).toBe('Enredo antigo')
  })

  it('com documento os momentos enviados são ignorados', async () => {
    plano(2, true)
    const res = await salvar({ enredo: 'E', episodios: eps_simples(2) })
    expect(res.status).toBe(200)
    expect(tabela().map((l) => l.blocos)).toEqual(['[]', '[]'])
  })

  it('lista mudada depois da aprovação: sem cenas aceita; com cenas mudando o 1 dá 409', async () => {
    plano(3)
    aprovar()
    let res = await salvar({ enredo: 'E', episodios: eps_simples(2) })
    expect(res.status).toBe(200)
    expect(tabela().map((l) => l.numero)).toEqual([1, 2])
    cenas(1)
    const antes = tabela()
    res = await salvar({ enredo: 'E', episodios: [{ numero: 2, titulo: 'T', resumo: 'r', momentos: ['a'] }, { numero: 1, titulo: 'U', resumo: 'r', momentos: ['a'] }, ...eps_simples(3).slice(2)] })
    expect(res.status).toBe(409)
    expect(tabela()).toEqual(antes)
  })

  it('acrescentar depois do último gerado: o 1, suas cenas, conclusão e memória ficam', async () => {
    plano(3)
    aprovar()
    cenas(1, 1)
    inst.banco.prepare('UPDATE episodios SET concluido_em = 123, memoria = ? WHERE projeto_id = ? AND numero = 1').run('Memória do 1', id)
    const ler_cenas = () => inst.banco.prepare('SELECT id, ordem, episodio FROM cenas WHERE projeto_id = ? ORDER BY ordem').all(id)
    const ler_ep1 = () => inst.banco.prepare('SELECT * FROM episodios WHERE projeto_id = ? AND numero = 1').get(id)
    const cenas_antes = ler_cenas()
    const ep1_antes = ler_ep1()
    const eps = [1, 2, 3, 4].map((n) => ({ numero: n, titulo: `Ep ${n}`, resumo: `Resumo ${n}`, momentos: [`m${n}a`, `m${n}b`] }))
    eps[0].titulo = 'Ep 1'
    const res = await salvar({ enredo: 'E', episodios: eps })
    expect(res.status).toBe(200)
    expect(tabela().map((l) => l.numero)).toEqual([1, 2, 3, 4])
    expect(ler_cenas()).toEqual(cenas_antes)
    expect(ler_ep1()).toEqual(ep1_antes)
    expect(tabela()[3]).toMatchObject({ titulo: 'Ep 4', blocos: JSON.stringify(['m4a', 'm4b']) })
  })

  it('remover episódio com cenas dá 409 e nada muda', async () => {
    plano(3)
    aprovar()
    cenas(1)
    const antes = tabela()
    const res = await salvar({ enredo: 'E', episodios: [2, 3].map((n) => ({ numero: n, titulo: `T${n}`, resumo: 'r', momentos: ['a'] })) })
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toContain('não podem sair nem mudar de lugar')
    expect(tabela()).toEqual(antes)
    expect(enredo()).toBe('Enredo antigo')
  })

  it('400 para título vazio e para momentos fora de 1 a 8; 404 e 422', async () => {
    plano(2)
    const ep = (n: number) => ({ numero: n, titulo: `T${n}`, resumo: 'r' })
    expect((await salvar({ enredo: 'E', episodios: [{ ...ep(1), titulo: '   ' }, ep(2)] })).status).toBe(400)
    expect((await salvar({ enredo: 'E', episodios: [{ ...ep(1), momentos: [] }, ep(2)] })).status).toBe(400)
    expect((await salvar({ enredo: 'E', episodios: [{ ...ep(1), momentos: Array(9).fill('m') }, ep(2)] })).status).toBe(400)
    expect((await salvar({ enredo: 'E', episodios: [ep(1)] }, 'nao-existe')).status).toBe(404)
    inst.banco.prepare('DELETE FROM episodios WHERE projeto_id = ?').run(id)
    expect((await salvar({ enredo: 'E', episodios: [ep(1)] })).status).toBe(422)
  })

  it('as cenas ficam intactas depois de salvar', async () => {
    plano(3, true)
    aprovar()
    cenas(1, 1, 2)
    const ler = () => inst.banco.prepare('SELECT id, ordem, episodio, descricao FROM cenas WHERE projeto_id = ? ORDER BY ordem').all(id)
    const antes = ler()
    const res = await salvar({ enredo: 'E2', episodios: [1, 2, 3].map((n) => ({ numero: n, titulo: `Novo ${n}`, resumo: 'r' })) })
    expect(res.status).toBe(200)
    expect(ler()).toEqual(antes)
  })
})
