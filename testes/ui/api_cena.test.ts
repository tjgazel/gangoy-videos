// episodio-editavel · 4.1 · Cliente da API: edição de cena, reescrita, sugestão, uso de vozes e geração pendente.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  descartar_sugestao,
  editar_cena,
  gerar_pendente_episodio,
  gerar_voz_cena,
  obter_sugestao,
  reescrever_cena,
  uso_vozes,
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

describe('editar_cena', () => {
  it('faz PATCH em /cenas/:ordem com o corpo parcial e devolve a cena', async () => {
    vi.stubGlobal('window', {})
    const cena = { ordem: 3, texto_fala: 'Olá', falante: 'Ana' }
    const fetchMock = mockarFetch({ cena }, true, 200)

    await expect(editar_cena('p1', 3, { texto_fala: 'Olá', duracao_s: 4 })).resolves.toEqual(cena)

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/cenas/3`)
    expect(init.method).toBe('PATCH')
    expect(init.body).toBe(JSON.stringify({ texto_fala: 'Olá', duracao_s: 4 }))
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json' })
  })
})

describe('reescrever_cena', () => {
  it('faz POST em /cenas/:ordem/reescrever com alvo e instrução e devolve os jobs', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ jobs: [{ id: 'j9', referencia: 'cena:p1:3' }] }, true, 202)

    await expect(reescrever_cena('p1', 3, 'imagem', 'Mais escuro')).resolves.toEqual({
      jobs: [{ id: 'j9', referencia: 'cena:p1:3' }],
    })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/cenas/3/reescrever`)
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ alvo: 'imagem', instrucao: 'Mais escuro' }))
  })
})

describe('obter_sugestao', () => {
  it('faz GET com ?alvo= e devolve a sugestão', async () => {
    vi.stubGlobal('window', {})
    const sugestao = { alvo: 'fala', criado_em: '2026-11-20T10:00:00Z', texto_fala: 'Nova', antes: 'Velha' }
    const fetchMock = mockarFetch({ sugestao }, true, 200)

    await expect(obter_sugestao('p1', 3, 'fala')).resolves.toEqual(sugestao)
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/cenas/3/sugestao?alvo=fala`, undefined)
  })

  it('devolve null no 404 (sem sugestão)', async () => {
    vi.stubGlobal('window', {})
    mockarFetch({ erro: 'Sem sugestão' }, false, 404, 'Not Found')

    await expect(obter_sugestao('p1', 3, 'imagem')).resolves.toBeNull()
  })

  it('repassa outros erros (ex.: 500) em vez de devolver null', async () => {
    vi.stubGlobal('window', {})
    mockarFetch({ erro: 'Falhou' }, false, 500, 'Internal Server Error')

    await expect(obter_sugestao('p1', 3, 'imagem')).rejects.toThrow('Falhou')
  })
})

describe('descartar_sugestao', () => {
  it('faz DELETE em /sugestao?alvo= e aceita 204 sem corpo', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch(undefined, true, 204)

    await expect(descartar_sugestao('p1', 3, 'fala')).resolves.toBeUndefined()

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1/cenas/3/sugestao?alvo=fala`)
    expect(init.method).toBe('DELETE')
  })
})

describe('uso_vozes', () => {
  it('faz GET em /vozes/uso e desembrulha a lista', async () => {
    vi.stubGlobal('window', {})
    const vozes = [{ dono: 'Ana', nome: 'Ana', voz: 'pt-BR-1', episodios_com_audio: [1, 2] }]
    const fetchMock = mockarFetch({ vozes }, true, 200)

    await expect(uso_vozes('p1')).resolves.toEqual(vozes)
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/vozes/uso`, undefined)
  })
})

describe('gerar_pendente_episodio', () => {
  it('faz POST em /episodios/:n/midia e devolve os jobs', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ jobs: [] }, true, 200)

    await expect(gerar_pendente_episodio('p1', 2)).resolves.toEqual({ jobs: [] })
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/episodios/2/midia`, { method: 'POST' })
  })
})

describe('gerar_voz_cena', () => {
  it('faz POST em /api/voz/:id/cena/:ordem e devolve os jobs', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ jobs: [{ id: 'j5', referencia: 'voz:p1:3' }] }, true, 202)

    await expect(gerar_voz_cena('p1', 3)).resolves.toEqual({ jobs: [{ id: 'j5', referencia: 'voz:p1:3' }] })
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/voz/p1/cena/3`, { method: 'POST' })
  })
})
