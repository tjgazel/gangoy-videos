// pacote-publicacao · 6.1 · Cliente do pacote: caminhos, métodos e corpos (via `request`, com token).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aprovar_pacote, gerar_pacote, ler_pacote, pedir_capa, pedir_descricao, salvar_pacote } from '@/api_pacote'

const BASE = 'http://127.0.0.1:8787'
const URL_PACOTE = `${BASE}/api/projetos/p1/episodios/2/pacote`

function mockar_fetch(corpo: unknown, status = 200) {
  const f = vi.fn(async () => ({ ok: status < 400, status, statusText: '', json: async () => corpo }))
  vi.stubGlobal('fetch', f)
  return f
}
afterEach(() => vi.unstubAllGlobals())

describe('cliente do pacote', () => {
  it('ler_pacote faz GET na rota do episódio', async () => {
    const f = mockar_fetch({ estado: 'sem' })
    expect(await ler_pacote('p1', 2)).toEqual({ estado: 'sem' })
    expect(f).toHaveBeenCalledWith(URL_PACOTE, undefined)
  })

  it('salvar_pacote faz PUT com o subconjunto de campos', async () => {
    const f = mockar_fetch({ estado: 'rascunho' })
    await salvar_pacote('p1', 2, { titulo: 'Meu título', capa_texto: 'RIO' })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(URL_PACOTE)
    expect(init.method).toBe('PUT')
    expect(JSON.parse(String(init.body))).toEqual({ titulo: 'Meu título', capa_texto: 'RIO' })
  })

  it('gerar_pacote manda a instrução só quando há texto', async () => {
    const f = mockar_fetch({ jobs: [] }, 202)
    await gerar_pacote('p1', 2, '  mais curto  ')
    await gerar_pacote('p1', 2, '   ')
    const chamadas = f.mock.calls as unknown as Array<[string, RequestInit]>
    expect(chamadas[0][0]).toBe(`${URL_PACOTE}/gerar`)
    expect(JSON.parse(String(chamadas[0][1].body))).toEqual({ instrucao: 'mais curto' })
    expect(JSON.parse(String(chamadas[1][1].body))).toEqual({})
  })

  it('aprovar_pacote faz POST em /aprovar e devolve os jobs', async () => {
    const f = mockar_fetch({ estado: 'aprovado', jobs: [{ id: 'j1', referencia: 'enredo:p1:ep_2' }] })
    const r = await aprovar_pacote('p1', 2)
    expect(r.jobs).toHaveLength(1)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${URL_PACOTE}/aprovar`)
    expect(init.method).toBe('POST')
  })

  it('pedir_capa manda modo e nova_versao; pedir_descricao faz POST em /descricao', async () => {
    const f = mockar_fetch({ jobs: [] }, 202)
    await pedir_capa('p1', 2, 'imagem', true)
    await pedir_capa('p1', 2, 'texto')
    await pedir_descricao('p1', 2)
    const c = f.mock.calls as unknown as Array<[string, RequestInit]>
    expect(c[0][0]).toBe(`${URL_PACOTE}/capa`)
    expect(JSON.parse(String(c[0][1].body))).toEqual({ modo: 'imagem', nova_versao: true })
    expect(JSON.parse(String(c[1][1].body))).toEqual({ modo: 'texto', nova_versao: false })
    expect(c[2][0]).toBe(`${URL_PACOTE}/descricao`)
  })

  it('erro da API vira exceção com a mensagem em pt-BR', async () => {
    mockar_fetch({ erro: 'Plano não aprovado.' }, 409)
    await expect(gerar_pacote('p1', 2)).rejects.toThrow('Plano não aprovado.')
  })
})
