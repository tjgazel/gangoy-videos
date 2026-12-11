// resumo-fiel-documento · 2.4 · Rotas dos fatos (lista, seleção/ordem, juntar, extrair) e remarcação
// pelo nível no PUT do projeto. Servidor real; o Ollama aponta para uma porta fechada.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { gravar_fatos, type FatoNovo, type Importancia } from '../../../backend/documento/fatos_documento'
import { obter_job } from '../../../backend/fila/fila_jobs'
import { canal_padrao } from '../../apoio/canal_padrao'

const TOKEN = 'token-de-teste'
const CORPO_PROJETO = { titulo: 'Projeto Fatos', num_cenas: 6 }
let dir: string
let inst: InstanciaServidor
let base: string
let id: string

interface FatoJson { id: string; ordem: number; texto: string; selecionado: boolean; travado: boolean; episodio: number | null }
interface RespostaFatos { nivel: string; fatos: FatoJson[]; estimativa: { fatos: number; minutos: number; episodios: number; fatos_por_episodio: number } }

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-fatos-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    seguranca: { token: TOKEN, origens: [] },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await req('POST', '/api/projetos', { ...CORPO_PROJETO, canal_id: await canal_padrao(base, { 'X-Gangoy-Token': TOKEN }), formato_id: 'pronto:ficcao' })
  expect(res.status).toBe(201)
  id = ((await res.json()) as { projeto: { id: string } }).projeto.id
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

function req(metodo: string, caminho: string, corpo?: unknown): Promise<Response> {
  return fetch(`${base}${caminho}`, {
    method: metodo,
    headers: { 'X-Gangoy-Token': TOKEN, ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
  })
}

function fatos(...importancias: Importancia[]): void {
  const novos: FatoNovo[] = importancias.map((importancia, i) => ({ texto: `Fato ${i + 1}`, pagina: 1, importancia, personagens: [] }))
  gravar_fatos(inst.banco, id, novos)
}

// Trava o fato: episódio 1 e uma cena do episódio 1.
function travar(fato_id: string): void {
  inst.banco.prepare('UPDATE fatos_documento SET episodio = 1 WHERE id = ?').run(fato_id)
  inst.banco
    .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, texto_fala, falante, duracao_s, seed, criado_em, episodio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(randomUUID(), id, 1, 'Cena 1', 'visual', 'fala', 'narrador', 4, 1, 1, 1)
}

async function listar(): Promise<RespostaFatos> {
  const res = await req('GET', `/api/projetos/${id}/fatos`)
  expect(res.status).toBe(200)
  return (await res.json()) as RespostaFatos
}

describe('GET /api/projetos/:id/fatos', () => {
  it('devolve nível, fatos e estimativa', async () => {
    fatos('essencial', 'relevante', 'detalhe')
    const corpo = await listar()
    expect(corpo.nivel).toBe('equilibrado')
    expect(corpo.fatos.map((f) => f.texto)).toEqual(['Fato 1', 'Fato 2', 'Fato 3'])
    expect(corpo.fatos.map((f) => f.selecionado)).toEqual([true, true, false])
    expect(corpo.estimativa.fatos).toBe(2)
  })

  it('404 para projeto inexistente', async () => {
    expect((await req('GET', '/api/projetos/nao-existe/fatos')).status).toBe(404)
  })
})

describe('PUT /api/projetos/:id/fatos', () => {
  it('reordena e desmarca', async () => {
    fatos('essencial', 'relevante', 'essencial')
    const [a, b, c] = (await listar()).fatos
    const res = await req('PUT', `/api/projetos/${id}/fatos`, {
      fatos: [{ id: c.id, selecionado: true }, { id: a.id, selecionado: false }, { id: b.id, selecionado: true }],
    })
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as RespostaFatos
    expect(corpo.fatos.map((f) => f.id)).toEqual([c.id, a.id, b.id])
    expect(corpo.fatos.map((f) => f.selecionado)).toEqual([true, false, true])
    expect(corpo.estimativa.fatos).toBe(2)
  })

  it('400 com corpo malformado', async () => {
    fatos('essencial')
    expect((await req('PUT', `/api/projetos/${id}/fatos`, { fatos: 'x' })).status).toBe(400)
    expect((await req('PUT', `/api/projetos/${id}/fatos`, { fatos: [{ id: 1 }] })).status).toBe(400)
  })

  it('409 ao desmarcar fato travado, sem mudar nada', async () => {
    fatos('essencial', 'relevante')
    const [a, b] = (await listar()).fatos
    travar(a.id)
    const res = await req('PUT', `/api/projetos/${id}/fatos`, {
      fatos: [{ id: a.id, selecionado: false }, { id: b.id, selecionado: false }],
    })
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toMatch(/travado/i)
    expect((await listar()).fatos.map((f) => f.selecionado)).toEqual([true, true])
  })
})

describe('POST /api/projetos/:id/fatos/juntar', () => {
  it('junta dois vizinhos: lista com 1 a menos', async () => {
    fatos('essencial', 'relevante', 'detalhe')
    const [a, b] = (await listar()).fatos
    const res = await req('POST', `/api/projetos/${id}/fatos/juntar`, { ids: [a.id, b.id] })
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as RespostaFatos
    expect(corpo.fatos).toHaveLength(2)
    expect(corpo.fatos[0].texto).toBe('Fato 1 Fato 2')
  })

  it('400 sem dois ids', async () => {
    expect((await req('POST', `/api/projetos/${id}/fatos/juntar`, { ids: ['x'] })).status).toBe(400)
  })
})

describe('POST /api/projetos/:id/fatos/extrair', () => {
  it('409 sem documento', async () => {
    const res = await req('POST', `/api/projetos/${id}/fatos/extrair`)
    expect(res.status).toBe(409)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toMatch(/documento/)
    expect(corpo.sugestao).toBeTruthy()
  })

  it('409 fora do modo resumo', async () => {
    inst.banco.prepare("UPDATE projetos SET documento_historia = 'Texto', modo_documento = 'integral' WHERE id = ?").run(id)
    expect((await req('POST', `/api/projetos/${id}/fatos/extrair`)).status).toBe(409)
  })

  it('202 com documento em modo resumo e enfileira extrair_fatos', async () => {
    inst.banco.prepare("UPDATE projetos SET documento_historia = 'Era uma vez.' WHERE id = ?").run(id)
    const res = await req('POST', `/api/projetos/${id}/fatos/extrair`)
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as { jobs: Array<{ id: string; referencia: string }> }
    expect(corpo.jobs).toHaveLength(1)
    expect(corpo.jobs[0].referencia).toBe(`fatos:${id}`)
    const job = obter_job(inst.banco, corpo.jobs[0].id)
    expect(job?.nome).toBe('extrair_fatos')
    await inst.executor.aguardar(corpo.jobs[0].id)
  })
})

describe('PUT /api/projetos/:id com nivel_resumo', () => {
  it('trocar de equilibrado para essencial remarca os fatos', async () => {
    fatos('essencial', 'essencial', 'relevante', 'relevante', 'relevante', 'detalhe', 'detalhe', 'detalhe', 'detalhe')
    expect((await listar()).estimativa.fatos).toBe(5)
    const res = await req('PUT', `/api/projetos/${id}`, { ...CORPO_PROJETO, nivel_resumo: 'essencial' })
    expect(res.status).toBe(200)
    const corpo = await listar()
    expect(corpo.nivel).toBe('essencial')
    expect(corpo.fatos.filter((f) => f.selecionado)).toHaveLength(2)
  })
})
