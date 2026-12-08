// resumo-geral-aprovado · 2.1 · Cliente da API: aprovar, salvar e regerar o plano; gerar_enredo com instrução.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  aprovar_plano,
  gerar_enredo,
  gerar_episodio,
  listar_episodios,
  salvar_plano,
} from '../../frontend/src/api'

const BASE = 'http://127.0.0.1:8787'

function mockarFetch(corpo: unknown, ok: boolean, status: number, statusText = '') {
  const fetchMock = vi.fn(async () => ({
    ok,
    status,
    statusText,
    json: async () => corpo,
  }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('gerar_enredo', () => {
  it('com instrução, manda { instrucao } no corpo em JSON', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ jobs: [{ id: 'j1', referencia: 'enredo:p1:final' }] }, true, 202)

    await expect(gerar_enredo('p1', 'Menos episódios')).resolves.toEqual({
      jobs: [{ id: 'j1', referencia: 'enredo:p1:final' }],
    })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/gerar-enredo`)
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ instrucao: 'Menos episódios' }))
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json' })
  })

  it('sem instrução, mantém a chamada de sempre (POST sem corpo)', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ jobs: [] }, true, 202)

    await gerar_enredo('p1')

    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/gerar-enredo`, { method: 'POST' })
  })
})

describe('aprovar_plano', () => {
  it('faz POST em /plano/aprovar e devolve os jobs', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ jobs: [{ id: 'j2', referencia: 'enredo:p1:ep_1' }] }, true, 202)

    await expect(aprovar_plano('p1')).resolves.toEqual({ jobs: [{ id: 'j2', referencia: 'enredo:p1:ep_1' }] })
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/plano/aprovar`, { method: 'POST' })
  })
})

describe('salvar_plano', () => {
  it('faz PUT em /plano com o corpo do plano em JSON', async () => {
    vi.stubGlobal('window', {})
    const resposta = { plano_aprovado: false, episodios: [] }
    const fetchMock = mockarFetch(resposta, true, 200)
    const plano = {
      enredo: 'Era uma vez.',
      episodios: [{ numero: 1, titulo: 'Começo', resumo: 'O herói parte.', momentos: ['saída da vila'] }],
    }

    await expect(salvar_plano('p1', plano)).resolves.toEqual(resposta)

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/plano`)
    expect(init.method).toBe('PUT')
    expect(init.body).toBe(JSON.stringify(plano))
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json' })
  })
})

describe('gerar_episodio', () => {
  it('faz POST na URL do episódio', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ jobs: [] }, true, 202)

    await gerar_episodio('p1', 2)

    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/gerar-enredo/episodio/2`, { method: 'POST' })
  })
})

describe('listar_episodios com plano', () => {
  it('devolve plano_aprovado e momentos de cada episódio', async () => {
    vi.stubGlobal('window', {})
    const corpo = {
      plano_aprovado: true,
      episodios: [
        { numero: 1, titulo: 'Início', resumo: 'r', cenas: 4, duracao_s: 60, estado: 'pronto', momentos: ['a', 'b'] },
      ],
    }
    const fetchMock = mockarFetch(corpo, true, 200)

    await expect(listar_episodios('p1')).resolves.toEqual(corpo)
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/episodios`, undefined)
  })
})
