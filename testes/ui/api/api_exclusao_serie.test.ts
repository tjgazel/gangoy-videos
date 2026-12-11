// apagar-serie · 3.1 · Cliente da API: resumo da exclusão e exclusão da série.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { excluir_projeto, resumo_exclusao } from '@/api'

const BASE = 'http://127.0.0.1:8787'

function mockarFetch(corpo: unknown, ok = true, status = 200) {
  const fetchMock = vi.fn(async () => ({ ok, status, statusText: '', json: async () => corpo }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe('resumo_exclusao', () => {
  it('faz GET em /api/projetos/:id/exclusao e devolve o resumo tipado', async () => {
    vi.stubGlobal('window', {})
    const resumo = { titulo: 'Lenda', canal_id: 'c1', episodios: 3, audios: 12, vozes_sem_dono: ['Ana', 'Rui'], jobs_ativos: 1 }
    const fetchMock = mockarFetch(resumo)

    const r = await resumo_exclusao('p1')

    expect(r).toEqual(resumo)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit | undefined]
    expect(url).toBe(`${BASE}/api/projetos/p1/exclusao`)
    expect(init?.method ?? 'GET').toBe('GET')
    const nomes: string[] = r.vozes_sem_dono
    const audios: number = r.audios
    expect([nomes.length, audios]).toEqual([2, 12])
  })
})

describe('excluir_projeto', () => {
  it('faz DELETE em /api/projetos/:id e devolve a resposta', async () => {
    vi.stubGlobal('window', {})
    const resposta = { ok: true, jobs_cancelados: 2, vozes_sem_dono: ['Ana'] }
    const fetchMock = mockarFetch(resposta)

    await expect(excluir_projeto('p1')).resolves.toEqual(resposta)

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/projetos/p1`)
    expect(init.method).toBe('DELETE')
  })

  it('409 vira erro com a mensagem e a sugestão do servidor', async () => {
    vi.stubGlobal('window', {})
    mockarFetch({ erro: 'Um job não parou.', sugestao: 'Cancele na Fila.' }, false, 409)

    await expect(excluir_projeto('p1')).rejects.toMatchObject({ message: 'Um job não parou.', sugestao: 'Cancele na Fila.', status: 409 })
  })
})
