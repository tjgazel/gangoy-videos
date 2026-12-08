// episodios-e-documento · 6.1 · Cliente da API: documento, episódios e exportar_mp4 com episódio.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ErroApi,
  enviar_documento,
  exportar_mp4,
  gerar_episodio,
  listar_episodios,
  remover_documento,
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

describe('enviar_documento', () => {
  it('upload pelo cliente: URL com nome, corpo cru e token', async () => {
    vi.stubGlobal('window', { gangoy: { token: 'X' } })
    const arquivo = new File(['texto da história'], 'historia.pdf', { type: 'application/pdf' })
    const fetchMock = mockarFetch({ nome: 'historia.pdf', caracteres: 17 }, true, 200)

    await expect(enviar_documento('p1', arquivo)).resolves.toEqual({ nome: 'historia.pdf', caracteres: 17 })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/documento?nome=historia.pdf`)
    expect(init.method).toBe('POST')
    expect(init.body).toBe(arquivo)
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/octet-stream', 'X-Gangoy-Token': 'X' })
  })

  it('codifica o nome do arquivo na query', async () => {
    vi.stubGlobal('window', {})
    const arquivo = new File(['x'], 'minha história.md', { type: 'text/markdown' })
    const fetchMock = mockarFetch({ nome: 'minha história.md', caracteres: 1 }, true, 200)

    await enviar_documento('p1', arquivo)

    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(`${BASE}/api/projetos/p1/documento?nome=minha%20hist%C3%B3ria.md`)
  })

  it('422 vira ErroApi com a sugestao', async () => {
    vi.stubGlobal('window', {})
    mockarFetch({ erro: 'Arquivo recusado.', sugestao: 'Envie um .txt, .md ou .pdf com texto.' }, false, 422)

    const erro = await enviar_documento('p1', new File(['x'], 'historia.pdf')).catch((e) => e)

    expect(erro).toBeInstanceOf(ErroApi)
    expect((erro as ErroApi).message).toBe('Arquivo recusado.')
    expect((erro as ErroApi).sugestao).toBe('Envie um .txt, .md ou .pdf com texto.')
  })
})

describe('remover_documento e episódios', () => {
  it('remover_documento chama DELETE na mesma rota, sem query', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ ok: true }, true, 200)

    await remover_documento('p1')

    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/documento`, { method: 'DELETE' })
  })

  it('listar_episodios chama GET e devolve a lista', async () => {
    vi.stubGlobal('window', {})
    const episodios = [{ numero: 1, titulo: 'Início', resumo: 'r', cenas: 4, duracao_s: 60, estado: 'pronto', momentos: [] }]
    const fetchMock = mockarFetch({ plano_aprovado: true, episodios }, true, 200)

    await expect(listar_episodios('p1')).resolves.toEqual({ plano_aprovado: true, episodios })
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/episodios`, undefined)
  })

  it('gerar_episodio chama POST com o número do episódio', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ jobs: [{ id: 'j9', referencia: 'enredo:p1:ep_2' }] }, true, 202)

    await expect(gerar_episodio('p1', 2)).resolves.toEqual({
      jobs: [{ id: 'j9', referencia: 'enredo:p1:ep_2' }],
    })
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/gerar-enredo/episodio/2`, { method: 'POST' })
  })
})

describe('exportar_mp4 com episódio', () => {
  it('sem episódio, a chamada é a de sempre', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ jobs: [] }, true, 202)

    await exportar_mp4('p1')

    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/exportar/p1`, { method: 'POST' })
  })

  it('com episódio, manda { episodio } no corpo em JSON', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ jobs: [] }, true, 202)

    await exportar_mp4('p1', 2)

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/exportar/p1`)
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ episodio: 2 }))
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json' })
  })
})
