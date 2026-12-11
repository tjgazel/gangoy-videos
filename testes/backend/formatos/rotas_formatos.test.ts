// formatos · 1.4 · Rotas HTTP da biblioteca de formatos (400 no corpo inválido, 404 inexistente, 409 em pronto).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { Formato, RespostaFormato, RespostaListaFormatos } from '../../../compartilhado/contratos/formato'
import { dados_formato_padrao_teste } from '../../apoio/formato_padrao'

let dir = ''
let inst: InstanciaServidor | null = null
let base = ''

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-formatos-rotas-'))
  inst = criar_servidor({ caminho_banco: path.join(dir, 'teste.sqlite'), porta: 0 })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})
afterAll(async () => {
  await inst?.parar()
  if (dir) rmSync(dir, { recursive: true, force: true })
})

const enviar = (metodo: string, url: string, corpo?: unknown) =>
  fetch(`${base}${url}`, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) })

async function criar(nome = 'Meu'): Promise<Formato> {
  const r = await enviar('POST', '/api/formatos', { nome, dados: dados_formato_padrao_teste() })
  expect(r.status).toBe(201)
  return ((await r.json()) as RespostaFormato).formato
}

describe('rotas de formatos', () => {
  it('lista os prontos primeiro e obtém um pronto', async () => {
    const f = await criar('Lista de teste')
    const { formatos } = (await (await fetch(`${base}/api/formatos`)).json()) as RespostaListaFormatos
    expect(formatos.slice(0, 3).map((x) => x.id)).toEqual(['pronto:ficcao', 'pronto:documental', 'pronto:lista'])
    expect(formatos.some((x) => x.id === f.id)).toBe(true)
    const r = await fetch(`${base}/api/formatos/pronto:documental`)
    expect(r.status).toBe(200)
    expect(((await r.json()) as RespostaFormato).formato.nome).toBe('Documental narrado')
  })

  it('cria, obtém, atualiza (voce nos campos mudados) e apaga', async () => {
    const f = await criar()
    expect(f.origem).toBe('zero')
    expect((await fetch(`${base}/api/formatos/${f.id}`)).status).toBe(200)
    const dados = dados_formato_padrao_teste()
    dados.forma.ppm = 180
    const r = await enviar('PUT', `/api/formatos/${f.id}`, { nome: 'Novo', dados })
    expect(r.status).toBe(200)
    const atualizado = ((await r.json()) as RespostaFormato).formato
    expect(atualizado).toMatchObject({ nome: 'Novo' })
    expect(atualizado.dados.forma.ppm).toBe(180)
    expect(atualizado.origem_campos['forma.ppm']).toBe('voce')
    expect((await enviar('DELETE', `/api/formatos/${f.id}`)).status).toBe(204)
    expect((await fetch(`${base}/api/formatos/${f.id}`)).status).toBe(404)
  })

  it('duplica um pronto como cópia', async () => {
    const r = await enviar('POST', '/api/formatos/pronto:lista/duplicar')
    expect(r.status).toBe(201)
    const c = ((await r.json()) as RespostaFormato).formato
    expect(c.origem).toBe('copia')
    expect(c.id).not.toBe('pronto:lista')
  })

  it('400 no corpo inválido', async () => {
    const dados = dados_formato_padrao_teste()
    expect((await enviar('POST', '/api/formatos', { dados })).status).toBe(400)
    expect((await enviar('POST', '/api/formatos', { nome: 'x', dados: { ...dados, extra: 1 } })).status).toBe(400)
    expect((await enviar('POST', '/api/formatos', { nome: '  ', dados })).status).toBe(400)
    const f = await criar()
    dados.forma.ppm = 999
    expect((await enviar('PUT', `/api/formatos/${f.id}`, { dados })).status).toBe(400)
  })

  it('404 em formato inexistente e 409 em pronto', async () => {
    expect((await fetch(`${base}/api/formatos/nao-existe`)).status).toBe(404)
    expect((await enviar('PUT', '/api/formatos/nao-existe', { nome: 'x' })).status).toBe(404)
    expect((await enviar('DELETE', '/api/formatos/nao-existe')).status).toBe(404)
    expect((await enviar('POST', '/api/formatos/nao-existe/duplicar')).status).toBe(404)
    const p = await enviar('PUT', '/api/formatos/pronto:ficcao', { nome: 'x' })
    expect(p.status).toBe(409)
    expect(((await p.json()) as { erro: string }).erro).toMatch(/prontos/)
    expect((await enviar('DELETE', '/api/formatos/pronto:ficcao')).status).toBe(409)
  })
})
