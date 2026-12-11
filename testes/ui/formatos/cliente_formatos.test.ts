// formatos · 5.1 · Funções do cliente da biblioteca de formatos (rotas de backend/formatos/rotas_formatos.ts).
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  apagar_formato,
  atualizar_formato,
  criar_formato,
  duplicar_formato,
  gerar_formato_de_referencias,
  listar_formatos,
  obter_formato,
} from '@/api'

const fetch_falso = vi.fn()
vi.stubGlobal('fetch', fetch_falso)
afterEach(() => vi.clearAllMocks())

function responder(status: number, corpo?: unknown) {
  fetch_falso.mockResolvedValueOnce({
    ok: status < 400,
    status,
    statusText: '',
    json: async () => corpo,
  })
}
const chamada = () => {
  const [url, opcoes] = fetch_falso.mock.calls[0] as [string, RequestInit | undefined]
  return { url: url.replace(/^https?:\/\/[^/]+/, ''), metodo: opcoes?.method ?? 'GET', corpo: opcoes?.body ? JSON.parse(String(opcoes.body)) : undefined }
}

describe('cliente de formatos', () => {
  it('listar_formatos devolve a lista da resposta', async () => {
    responder(200, { formatos: [{ id: 'pronto:ficcao' }] })
    expect(await listar_formatos()).toEqual([{ id: 'pronto:ficcao' }])
    expect(chamada()).toMatchObject({ url: '/api/formatos', metodo: 'GET' })
  })

  it('obter_formato devolve o formato', async () => {
    responder(200, { formato: { id: 'f1' } })
    expect(await obter_formato('f1')).toEqual({ id: 'f1' })
    expect(chamada().url).toBe('/api/formatos/f1')
  })

  it('criar_formato faz POST com o corpo e devolve o formato', async () => {
    responder(201, { formato: { id: 'f2' } })
    await criar_formato({ nome: 'X', dados: {} as never })
    expect(chamada()).toMatchObject({ url: '/api/formatos', metodo: 'POST', corpo: { nome: 'X', dados: {} } })
  })

  it('atualizar_formato faz PUT, apagar_formato faz DELETE (204) e duplicar_formato faz POST', async () => {
    responder(200, { formato: { id: 'f1' } })
    await atualizar_formato('f1', { nome: 'Novo' })
    expect(chamada()).toMatchObject({ url: '/api/formatos/f1', metodo: 'PUT', corpo: { nome: 'Novo' } })
    fetch_falso.mockClear()
    responder(204)
    await apagar_formato('f1')
    expect(chamada()).toMatchObject({ url: '/api/formatos/f1', metodo: 'DELETE' })
    fetch_falso.mockClear()
    responder(201, { formato: { id: 'f3' } })
    expect((await duplicar_formato('pronto:ficcao')).id).toBe('f3')
    expect(chamada()).toMatchObject({ url: '/api/formatos/pronto%3Aficcao/duplicar', metodo: 'POST' })
  })

  it('gerar_formato_de_referencias envia os ids e devolve o job enfileirado', async () => {
    responder(202, { job: { id: 'j1', referencia: 'formato:r1+r2' } })
    const r = await gerar_formato_de_referencias(['r1', 'r2'])
    expect(r.job.id).toBe('j1')
    expect(chamada()).toMatchObject({ url: '/api/formatos/gerar', metodo: 'POST', corpo: { referencias_ids: ['r1', 'r2'] } })
  })
})
