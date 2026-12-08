// episodio-concluido-e-continuacao · 2.1 · Cliente da API: concluir, reabrir, memória e replanejar.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  concluir_episodio,
  reabrir_episodio,
  replanejar_plano,
  salvar_memoria,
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

describe('concluir_episodio', () => {
  it('faz POST em /episodios/:n/concluir e devolve os jobs', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ jobs: [{ id: 'j1' }] }, true, 202)
    await expect(concluir_episodio('p1', 2)).resolves.toEqual({ jobs: [{ id: 'j1' }] })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/episodios/2/concluir`)
    expect(init.method).toBe('POST')
  })

  it('no 409 rejeita com a mensagem e a sugestão da API', async () => {
    vi.stubGlobal('window', {})
    mockarFetch({ erro: 'Final desatualizado', sugestao: 'Exporte de novo' }, false, 409, 'Conflict')
    await expect(concluir_episodio('p1', 1)).rejects.toMatchObject({
      message: 'Final desatualizado',
      sugestao: 'Exporte de novo',
    })
  })
})

describe('reabrir_episodio', () => {
  it('faz DELETE em /episodios/:n/concluir', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ ok: true }, true, 200)
    await expect(reabrir_episodio('p1', 1)).resolves.toEqual({ ok: true })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/episodios/1/concluir`)
    expect(init.method).toBe('DELETE')
  })
})

describe('salvar_memoria', () => {
  it('faz PATCH em /episodios/:n com { memoria } e devolve o episódio', async () => {
    vi.stubGlobal('window', {})
    const episodio = { numero: 1, memoria: 'Texto novo' }
    const fetchMock = mockarFetch({ episodio }, true, 200)
    await expect(salvar_memoria('p1', 1, 'Texto novo')).resolves.toEqual({ episodio })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/episodios/1`)
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body as string)).toEqual({ memoria: 'Texto novo' })
  })
})

describe('replanejar_plano', () => {
  it('com instrução manda { instrucao }', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ jobs: [] }, true, 202)
    await replanejar_plano('p1', 'Mais episódios')
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/plano/replanejar`)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({ instrucao: 'Mais episódios' })
  })

  it('sem instrução não manda corpo', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ jobs: [] }, true, 202)
    await replanejar_plano('p1')
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(init.method).toBe('POST')
    expect(init.body).toBeUndefined()
  })
})
