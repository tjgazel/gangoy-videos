// pacote-publicacao · 1.4 · Rotas de leitura e edição do pacote (spec pacote-episodio: "Pacote do episódio" e
// "Limites dos campos do pacote").
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { canal_semente } from '../../apoio/canal_semente'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'
import type { RespostaPacote } from '../../../compartilhado/contratos/pacote'
import { gravar_assinatura_roteiro } from '../../../backend/roteiro/pacote_do_roteiro'
import { aprovar_pacote_de_teste } from '../../apoio/pacote_aprovado'

let dir = ''
let inst: InstanciaServidor
let base = ''

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-pacote-rotas-'))
  inst = criar_servidor({ caminho_banco: path.join(dir, 'teste.sqlite'), porta: 0, url_ollama: 'http://127.0.0.1:1', url_comfyui: 'http://127.0.0.1:1' })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  inst.banco.prepare("INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id, formato) VALUES ('p1', 'S', 1, 1, ?, ?)").run(canal_semente(inst.banco), formato_json_padrao_teste())
  inst.banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p1', 1, 'E1', 'R1'), ('p1', 2, 'E2', 'R2'), ('p1', 3, 'E3', 'R3')").run()
})
afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

const url = '/api/projetos/p1/episodios'
const pedir = (metodo: string, caminho: string, corpo?: unknown) =>
  fetch(`${base}${caminho}`, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) })

describe('GET do pacote', () => {
  it('episódio sem pacote: 200, estado sem, pacote nulo e capa inexistente', async () => {
    const r = await pedir('GET', `${url}/1/pacote`)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({
      estado: 'sem', pacote: null, capa: { existe: false, desatualizada: false }, roteiro_desatualizado: false, exemplos: { titulos: [], ganchos: [] }, pasta: null,
    })
  })

  it('episódio ou série inexistente: 404 com mensagem em pt-BR', async () => {
    const r = await pedir('GET', `${url}/9/pacote`)
    expect(r.status).toBe(404)
    expect(((await r.json()) as { erro: string }).erro).toMatch(/não encontrado/i)
    expect((await pedir('GET', '/api/projetos/nao/episodios/1/pacote')).status).toBe(404)
  })
})

describe('PUT do pacote', () => {
  it('cria o rascunho com a promessa e devolve o pacote', async () => {
    const r = await pedir('PUT', `${url}/1/pacote`, { promessa: 'Só a promessa' })
    expect(r.status).toBe(200)
    const corpo = (await r.json()) as RespostaPacote
    expect(corpo.estado).toBe('rascunho')
    expect(corpo.pacote?.promessa).toBe('Só a promessa')
    const outra = (await (await pedir('GET', `${url}/1/pacote`)).json()) as RespostaPacote
    expect(outra.pacote?.promessa).toBe('Só a promessa')
  })

  it('400 em campo desconhecido e em título de 101 caracteres, sem gravar', async () => {
    expect((await pedir('PUT', `${url}/1/pacote`, { aprovado_em: 1 })).status).toBe(400)
    const r = await pedir('PUT', `${url}/1/pacote`, { titulo: 'x'.repeat(101) })
    expect(r.status).toBe(400)
    expect(((await r.json()) as { erro: string }).erro).toMatch(/inválid/i)
    expect(inst.banco.prepare('SELECT COUNT(*) AS n FROM pacotes').get()).toEqual({ n: 0 })
  })

  it('409 em título nulo de pacote aprovado', async () => {
    await pedir('PUT', `${url}/1/pacote`, { titulo: 'Um título bom' })
    inst.banco.prepare("UPDATE pacotes SET aprovado_em = 5 WHERE projeto_id = 'p1'").run()
    const r = await pedir('PUT', `${url}/1/pacote`, { titulo: null })
    expect(r.status).toBe(409)
    const corpo = (await (await pedir('GET', `${url}/1/pacote`)).json()) as RespostaPacote
    expect(corpo.estado).toBe('aprovado')
    expect(corpo.pacote?.titulo).toBe('Um título bom')
  })

  it('404 no episódio inexistente', async () => {
    expect((await pedir('PUT', `${url}/9/pacote`, { promessa: 'x' })).status).toBe(404)
  })
})

// pacote-publicacao · 3.4 (D6) · O GET avisa quando o título ou a promessa mudaram depois das cenas escritas.
describe('GET do pacote · roteiro desatualizado', () => {
  it('falso logo depois de escrever o roteiro, verdadeiro depois de editar a promessa e falso de novo ao regravar a assinatura', async () => {
    aprovar_pacote_de_teste(inst.banco, 'p1', 1, { titulo: 'Título A', promessa: 'Promessa A' })
    gravar_assinatura_roteiro(inst.banco, 'p1', 1, { titulo: 'Título A', promessa: 'Promessa A' })
    const ler = async () => ((await (await pedir('GET', `${url}/1/pacote`)).json()) as RespostaPacote).roteiro_desatualizado
    expect(await ler()).toBe(false)
    expect((await pedir('PUT', `${url}/1/pacote`, { promessa: 'Promessa B' })).status).toBe(200)
    expect(await ler()).toBe(true)
    gravar_assinatura_roteiro(inst.banco, 'p1', 1, { titulo: 'Título A', promessa: 'Promessa B' })
    expect(await ler()).toBe(false)
  })

  it('pacote aprovado sem roteiro escrito não está desatualizado', async () => {
    aprovar_pacote_de_teste(inst.banco, 'p1', 2)
    const r = (await (await pedir('GET', `${url}/2/pacote`)).json()) as RespostaPacote
    expect(r.roteiro_desatualizado).toBe(false)
  })
})
