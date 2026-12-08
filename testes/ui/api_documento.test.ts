// documento-por-paginas · 2.1 · Cliente da API: análise do documento e envio com intervalo de páginas.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { analisar_documento, enviar_documento } from '../../frontend/src/api'

const BASE = 'http://127.0.0.1:8787'

function mockarFetch(corpo: unknown, ok = true, status = 200, statusText = '') {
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

describe('analisar_documento', () => {
  it('POST cru com o nome na query e o arquivo como corpo', async () => {
    vi.stubGlobal('window', {})
    const arquivo = new File(['%PDF-1.4 texto'], 'livro.pdf', { type: 'application/pdf' })
    const analise = {
      nome: 'livro.pdf',
      paginas: 3,
      numeracao: 'rotulos',
      rotulos: ['i', 'ii', 'iii'],
      inicios: ['a', 'b', 'c'],
      tamanhos: [10, 20, 30],
    }
    const fetchMock = mockarFetch(analise)

    await expect(analisar_documento(arquivo)).resolves.toEqual(analise)

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/documentos/analisar?nome=livro.pdf`)
    expect(init.method).toBe('POST')
    expect(init.body).toBe(arquivo)
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/octet-stream' })
  })
})

describe('enviar_documento com intervalo de páginas', () => {
  const resposta = { nome: 'livro.pdf', caracteres: 10, paginas: 9, pagina_inicio: 5, pagina_fim: 9 }

  it('põe pagina_inicio e pagina_fim na query quando preenchidos', async () => {
    vi.stubGlobal('window', {})
    const arquivo = new File(['texto'], 'livro.pdf', { type: 'application/pdf' })
    const fetchMock = mockarFetch(resposta)

    await expect(enviar_documento('p1', arquivo, { pagina_inicio: '5', pagina_fim: 'iv' })).resolves.toEqual(resposta)

    const [url] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/documento?nome=livro.pdf&pagina_inicio=5&pagina_fim=iv`)
  })

  it('sem intervalo, não manda os parâmetros de página', async () => {
    vi.stubGlobal('window', {})
    const arquivo = new File(['texto'], 'livro.pdf', { type: 'application/pdf' })
    const fetchMock = mockarFetch(resposta)

    await enviar_documento('p1', arquivo)

    const [url] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/documento?nome=livro.pdf`)
  })

  it('com strings vazias, não manda os parâmetros de página', async () => {
    vi.stubGlobal('window', {})
    const arquivo = new File(['texto'], 'livro.pdf', { type: 'application/pdf' })
    const fetchMock = mockarFetch(resposta)

    await enviar_documento('p1', arquivo, { pagina_inicio: '', pagina_fim: '' })

    const [url] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/documento?nome=livro.pdf`)
  })
})
