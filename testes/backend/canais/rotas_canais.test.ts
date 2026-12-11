// estudio-base · 1.3 · Rotas dos canais (spec canais: "Cadastro do canal", "Séries do canal" e
// "Referências do canal"). Servidor real com banco temporário; projetos e referências entram direto
// no banco (a criação de projeto com canal é a tarefa 1.5).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { MARCA_PADRAO, type Canal, type CanalDetalhado, type CanalNaLista } from '../../../compartilhado/contratos/canal'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'

let dir: string
let inst: InstanciaServidor
let base: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-canais-rotas-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

function req(metodo: string, caminho: string, corpo?: unknown): Promise<Response> {
  return fetch(`${base}${caminho}`, {
    method: metodo,
    headers: corpo === undefined ? {} : { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
}

async function criar(nome: string): Promise<Canal> {
  const res = await req('POST', '/api/canais', { nome })
  expect(res.status).toBe(201)
  return ((await res.json()) as { canal: Canal }).canal
}

function inserir_projeto(canal_id: string, titulo: string, quando: number): string {
  const id = randomUUID()
  inst.banco
    .prepare('INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id, formato) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, titulo, quando, quando, canal_id, formato_json_padrao_teste())
  return id
}

function inserir_referencia(nome: string): string {
  const id = randomUUID()
  const agora = Date.now()
  inst.banco
    .prepare(`INSERT INTO referencias (id, tipo, url, nome, idioma, estado, criada_em, atualizada_em)
              VALUES (?, 'canal', ?, ?, 'pt', 'estudada', ?, ?)`)
    .run(id, `https://www.youtube.com/@${id}`, nome, agora, agora)
  return id
}

describe('rotas /api/canais', () => {
  it('Criar e listar', async () => {
    const canal = await criar('Gangoy Bíblia')
    expect(canal.idioma).toBe('pt')
    expect(canal.feito_para_criancas).toBe(false)
    expect(canal.marca).toEqual(MARCA_PADRAO)

    const res = await req('GET', '/api/canais')
    expect(res.status).toBe(200)
    const { canais } = (await res.json()) as { canais: CanalNaLista[] }
    const achado = canais.find((c) => c.id === canal.id)
    expect(achado?.nome).toBe('Gangoy Bíblia')
    expect(achado?.num_series).toBe(0)

    const um = await req('GET', `/api/canais/${canal.id}`)
    expect(um.status).toBe(200)
    expect(((await um.json()) as { canal: CanalDetalhado }).canal.id).toBe(canal.id)
    expect((await req('GET', '/api/canais/nao-existe')).status).toBe(404)
  })

  it('Data do canal: criado_em e atualizado_em são gravados como inteiro', async () => {
    const canal = await criar('Canal de datas')
    const linha = inst.banco
      .prepare('SELECT typeof(criado_em) AS t1, typeof(atualizado_em) AS t2 FROM canais WHERE id = ?')
      .get(canal.id) as { t1: string; t2: string }
    expect(linha).toEqual({ t1: 'integer', t2: 'integer' })
  })

  it('Nome repetido e campo inválido', async () => {
    const canal = await criar('Gangoy Bíblia')
    expect((await req('POST', '/api/canais', { nome: 'gangoy biblia' })).status).toBe(409)

    const res = await req('PUT', `/api/canais/${canal.id}`, { idioma: 'es' })
    expect(res.status).toBe(400)
    expect(JSON.stringify(await res.json())).toContain('idioma')

    const ok = await req('PUT', `/api/canais/${canal.id}`, { publico: 'Famílias' })
    expect(ok.status).toBe(200)
    expect(((await ok.json()) as { canal: Canal }).canal.publico).toBe('Famílias')
    expect((await req('PUT', '/api/canais/nao-existe', { publico: 'x' })).status).toBe(404)
  })

  it('Excluir canal com série', async () => {
    const canal = await criar('Canal Com Série')
    const antigo = inserir_projeto(canal.id, 'Série antiga', 1000)
    const novo = inserir_projeto(canal.id, 'Série nova', 2000)

    expect((await req('DELETE', `/api/canais/${canal.id}`)).status).toBe(409)
    expect((await req('GET', `/api/canais/${canal.id}`)).status).toBe(200)

    const res = await req('GET', `/api/canais/${canal.id}/series`)
    expect(res.status).toBe(200)
    const { series } = (await res.json()) as { series: Array<{ id: string }> }
    expect(series.map((s) => s.id)).toEqual([novo, antigo])
    expect((await req('GET', '/api/canais/nao-existe/series')).status).toBe(404)

    const lista = (await (await req('GET', '/api/canais')).json()) as { canais: CanalNaLista[] }
    expect(lista.canais.find((c) => c.id === canal.id)?.num_series).toBe(2)

    // Sem séries, a exclusão passa.
    const vazio = await criar('Canal Vazio')
    expect((await req('DELETE', `/api/canais/${vazio.id}`)).status).toBe(204)
    expect((await req('GET', `/api/canais/${vazio.id}`)).status).toBe(404)
  })

  it('Vincular referências', async () => {
    const canal = await criar('Canal Inspirado')
    const r1 = inserir_referencia('Ref Um')
    const r2 = inserir_referencia('Ref Dois')

    expect((await req('PUT', `/api/canais/${canal.id}/referencias`, { ids: 'nao-lista' })).status).toBe(400)

    const res = await req('PUT', `/api/canais/${canal.id}/referencias`, { ids: [r1, r2] })
    expect(res.status).toBe(200)
    const ler = async () =>
      ((await (await req('GET', `/api/canais/${canal.id}`)).json()) as { canal: CanalDetalhado }).canal
    expect((await ler()).referencias.map((r) => r.id).sort()).toEqual([r1, r2].sort())

    expect((await req('DELETE', `/api/referencias/${r1}`)).status).toBe(204)
    expect((await ler()).referencias.map((r) => r.id)).toEqual([r2])
  })

  // estudio-base · 4.6 · A listagem de referências traz os canais vinculados (Descobrir mostra "Usada em").
  it('Canais vinculados na listagem de referências', async () => {
    const a = await criar('Gangoy Mistérios')
    const b = await criar('Gangoy Bíblia')
    const r1 = inserir_referencia('Ref Um')
    const r2 = inserir_referencia('Ref Dois')
    expect((await req('PUT', `/api/canais/${a.id}/referencias`, { ids: [r1] })).status).toBe(200)
    expect((await req('PUT', `/api/canais/${b.id}/referencias`, { ids: [r1] })).status).toBe(200)

    const lista = ((await (await req('GET', '/api/referencias')).json()) as {
      referencias: { id: string; canais: { id: string; nome: string }[] }[]
    }).referencias
    const um = lista.find((r) => r.id === r1)!
    const dois = lista.find((r) => r.id === r2)!
    expect(um.canais.map((c) => c.nome).sort()).toEqual(['Gangoy Bíblia', 'Gangoy Mistérios'])
    expect(um.canais.find((c) => c.nome === 'Gangoy Mistérios')!.id).toBe(a.id)
    expect(dois.canais).toEqual([])
  })
})
