// pacote-publicacao · 3.1 (D4, D5) · `POST .../pacote/aprovar` e o título único do episódio (spec pacote-episodio:
// "Aprovação do pacote", "Aprovação do pacote escreve o roteiro" e "Título do episódio igual ao do pacote aprovado").
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { canal_semente } from '../../apoio/canal_semente'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'
import type { RespostaPacote } from '../../../compartilhado/contratos/pacote'

let dir = ''
let inst: InstanciaServidor
let base = ''

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-pacote-aprovar-'))
  inst = criar_servidor({ caminho_banco: path.join(dir, 'teste.sqlite'), porta: 0, url_ollama: 'http://127.0.0.1:1', url_comfyui: 'http://127.0.0.1:1' })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  inst.banco.prepare("INSERT INTO projetos (id, titulo, alias, criado_em, atualizado_em, canal_id, formato, enredo, plano_aprovado_em) VALUES ('p1', 'S', 'serie', 1, 1, ?, ?, 'Enredo', 5)").run(canal_semente(inst.banco), formato_json_padrao_teste())
  inst.banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo, blocos) VALUES ('p1', 1, 'E1', 'R1', '[\"m\"]'), ('p1', 2, 'E2', 'R2', '[\"m\"]')").run()
})
afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

const url = '/api/projetos/p1/episodios'
const pedir = (metodo: string, caminho: string, corpo?: unknown) =>
  fetch(`${base}${caminho}`, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) })
const completo = { titulo: 'O dia em que o rio sumiu', promessa: 'Vamos descobrir o rio.', capa_conceito: 'Rio seco', capa_texto: 'O RIO SUMIU' }
const preencher = (n: number, campos: Record<string, unknown> = completo) => pedir('PUT', `${url}/${n}/pacote`, campos)
const titulo_ep = (n: number) => (inst.banco.prepare('SELECT titulo FROM episodios WHERE projeto_id = ? AND numero = ?').get('p1', n) as { titulo: string }).titulo
const jobs_cenas = () => inst.banco.prepare("SELECT referencia FROM jobs WHERE nome = 'gerar_cenas_episodio'").all() as Array<{ referencia: string }>
const inserir_cena = (n: number) =>
  inst.banco.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, episodio) VALUES (?, 'p1', 1, 'd', 's', 1, ?)").run(`c${n}`, n)

describe('POST .../pacote/aprovar', () => {
  it('422 citando o que falta e o pacote continua em rascunho', async () => {
    await preencher(1, { promessa: 'x', capa_conceito: 'y' })
    const r = await pedir('POST', `${url}/1/pacote/aprovar`)
    expect(r.status).toBe(422)
    const erro = ((await r.json()) as { erro: string; sugestao?: string })
    expect(JSON.stringify(erro)).toMatch(/título/i)
    expect(JSON.stringify(erro)).toMatch(/texto da capa/i)
    const g = (await (await pedir('GET', `${url}/1/pacote`)).json()) as RespostaPacote
    expect(g.estado).toBe('rascunho')
    expect(titulo_ep(1)).toBe('E1')
  })

  it('422 também sem pacote nenhum', async () => {
    expect((await pedir('POST', `${url}/1/pacote/aprovar`)).status).toBe(422)
  })

  it('200 sem imagem de capa: estado aprovado, título do episódio trocado e job do bloco 1', async () => {
    await preencher(1)
    const r = await pedir('POST', `${url}/1/pacote/aprovar`)
    expect(r.status).toBe(200)
    const corpo = (await r.json()) as RespostaPacote & { jobs: Array<{ id: string; referencia: string }> }
    expect(corpo.estado).toBe('aprovado')
    expect(corpo.pacote?.aprovado_em).toEqual(expect.any(Number))
    expect(corpo.jobs).toHaveLength(1)
    expect(corpo.jobs[0].referencia).toBe('enredo:p1:ep_1_b1')
    expect(titulo_ep(1)).toBe('O dia em que o rio sumiu')
  })

  it('já aprovado: 200 sem job novo', async () => {
    await preencher(1)
    await pedir('POST', `${url}/1/pacote/aprovar`)
    inst.banco.prepare("DELETE FROM jobs WHERE nome = 'gerar_cenas_episodio'").run()
    const r = await pedir('POST', `${url}/1/pacote/aprovar`)
    expect(r.status).toBe(200)
    expect(((await r.json()) as { jobs: unknown[] }).jobs).toEqual([])
    expect(jobs_cenas()).toEqual([])
  })

  it('episódio com cenas: jobs vazio e as cenas continuam', async () => {
    inserir_cena(1)
    await preencher(1)
    const r = await pedir('POST', `${url}/1/pacote/aprovar`)
    expect(((await r.json()) as { jobs: unknown[] }).jobs).toEqual([])
    expect(jobs_cenas()).toEqual([])
    expect(inst.banco.prepare('SELECT COUNT(*) AS n FROM cenas').get()).toEqual({ n: 1 })
  })

  it('episódio 2 com o 1 não concluído: aprova e jobs vazio; com o 1 concluído devolve o job', async () => {
    await preencher(2)
    const r = await pedir('POST', `${url}/2/pacote/aprovar`)
    expect(((await r.json()) as RespostaPacote & { jobs: unknown[] }).jobs).toEqual([])
    expect(((await (await pedir('GET', `${url}/2/pacote`)).json()) as RespostaPacote).estado).toBe('aprovado')
    inst.banco.prepare('UPDATE pacotes SET aprovado_em = NULL WHERE numero = 2').run()
    inst.banco.prepare('UPDATE episodios SET concluido_em = 7 WHERE numero = 1').run()
    const r2 = await pedir('POST', `${url}/2/pacote/aprovar`)
    expect(((await r2.json()) as { jobs: Array<{ referencia: string }> }).jobs[0].referencia).toBe('enredo:p1:ep_2_b1')
  })

  it('plano não aprovado: aprova mas jobs vazio', async () => {
    inst.banco.prepare('UPDATE projetos SET plano_aprovado_em = NULL').run()
    await preencher(1)
    const r = await pedir('POST', `${url}/1/pacote/aprovar`)
    expect(r.status).toBe(200)
    expect(((await r.json()) as { jobs: unknown[] }).jobs).toEqual([])
  })

  it('404 em episódio inexistente', async () => {
    expect((await pedir('POST', `${url}/9/pacote/aprovar`)).status).toBe(404)
  })
})

describe('título único (D5)', () => {
  it('editar o título do pacote aprovado grava no episódio; em rascunho não muda o episódio', async () => {
    await preencher(1, { titulo: 'Rascunho' })
    expect(titulo_ep(1)).toBe('E1')
    await preencher(1)
    await pedir('POST', `${url}/1/pacote/aprovar`)
    await pedir('PUT', `${url}/1/pacote`, { titulo: 'Outro título' })
    expect(titulo_ep(1)).toBe('Outro título')
  })

  it('PUT /plano com outro título em episódio de pacote aprovado grava no pacote e nas variações', async () => {
    await preencher(1)
    await pedir('POST', `${url}/1/pacote/aprovar`)
    const r = await pedir('PUT', '/api/projetos/p1/plano', {
      enredo: 'Enredo',
      episodios: [{ numero: 1, titulo: 'Título do plano', resumo: 'R1' }, { numero: 2, titulo: 'E2 novo', resumo: 'R2' }],
    })
    expect(r.status).toBe(200)
    const g = (await (await pedir('GET', `${url}/1/pacote`)).json()) as RespostaPacote
    expect(g.pacote?.titulo).toBe('Título do plano')
    expect(g.pacote?.titulos).toContain('Título do plano')
    expect(titulo_ep(1)).toBe('Título do plano')
  })

  it('PUT /plano não mexe no pacote em rascunho', async () => {
    await preencher(2, { titulo: 'Rascunho 2' })
    await pedir('PUT', '/api/projetos/p1/plano', {
      enredo: 'Enredo', episodios: [{ numero: 1, titulo: 'E1', resumo: 'R1' }, { numero: 2, titulo: 'Novo E2', resumo: 'R2' }],
    })
    const g = (await (await pedir('GET', `${url}/2/pacote`)).json()) as RespostaPacote
    expect(g.pacote?.titulo).toBe('Rascunho 2')
  })
})
