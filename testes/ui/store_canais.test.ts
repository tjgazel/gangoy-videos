// estudio-base · 4.1 · D9 · Cliente da API de canais e store `canais`, com `fetch` simulado.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import {
  criar_canal,
  editar_canal,
  enviar_logo,
  excluir_canal,
  ler_canal,
  listar_canais,
  listar_series,
  url_logo,
  vincular_referencias,
} from '../../frontend/src/api'
import type { CanalDetalhado } from '../../frontend/src/api'
import { useCanaisStore } from '../../frontend/src/stores/canais'

const BASE = 'http://127.0.0.1:8787'

const marca = { cor_principal: '#7C5CFF', cor_destaque: '#F5B700', fonte_titulos: 'Inter', logo: null }
const canal = (extra: Record<string, unknown> = {}) => ({
  id: 'c1',
  nome: 'Canal Um',
  publico: '',
  feito_para_criancas: false,
  idioma: 'pt',
  marca,
  criado_em: 1,
  atualizado_em: 2,
  ...extra,
})

type Resposta = { corpo?: unknown; ok?: boolean; status?: number }

// Cada chamada consome a próxima resposta da fila.
function mockarFetch(...respostas: Resposta[]) {
  const fila = [...respostas]
  const fetchMock = vi.fn(async () => {
    const r = fila.shift() ?? { corpo: {} }
    const status = r.status ?? 200
    return { ok: r.ok ?? (status >= 200 && status < 300), status, statusText: '', json: async () => r.corpo }
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function chamada(fetchMock: ReturnType<typeof mockarFetch>, i = 0): [string, RequestInit | undefined] {
  return fetchMock.mock.calls[i] as unknown as [string, RequestInit | undefined]
}

beforeEach(() => {
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('api de canais', () => {
  it('listar_canais faz GET /api/canais e devolve a lista', async () => {
    const f = mockarFetch({ corpo: { canais: [canal({ num_series: 2 })] } })
    await expect(listar_canais()).resolves.toEqual([canal({ num_series: 2 })])
    const [url, init] = chamada(f)
    expect(url).toBe(`${BASE}/api/canais`)
    expect(init?.method ?? 'GET').toBe('GET')
  })

  it('ler_canal faz GET /api/canais/:id e devolve o canal detalhado', async () => {
    const f = mockarFetch({ corpo: { canal: canal({ referencias: [] }) } })
    await expect(ler_canal('c 1')).resolves.toEqual(canal({ referencias: [] }))
    expect(chamada(f)[0]).toBe(`${BASE}/api/canais/c%201`)
  })

  it('criar_canal faz POST com JSON e devolve o canal', async () => {
    const f = mockarFetch({ corpo: { canal: canal() }, status: 201 })
    await expect(criar_canal({ nome: 'Canal Um', idioma: 'pt' })).resolves.toEqual(canal())
    const [url, init] = chamada(f)
    expect(url).toBe(`${BASE}/api/canais`)
    expect(init?.method).toBe('POST')
    expect((init?.headers as Record<string, string>)['Content-Type']).toBe('application/json')
    expect(JSON.parse(String(init?.body))).toEqual({ nome: 'Canal Um', idioma: 'pt' })
  })

  it('editar_canal faz PUT com JSON', async () => {
    const f = mockarFetch({ corpo: { canal: canal({ nome: 'Novo' }) } })
    await expect(editar_canal('c1', { nome: 'Novo' })).resolves.toEqual(canal({ nome: 'Novo' }))
    const [url, init] = chamada(f)
    expect(url).toBe(`${BASE}/api/canais/c1`)
    expect(init?.method).toBe('PUT')
    expect(JSON.parse(String(init?.body))).toEqual({ nome: 'Novo' })
  })

  it('excluir_canal faz DELETE e aceita 204', async () => {
    const f = mockarFetch({ status: 204 })
    await expect(excluir_canal('c1')).resolves.toBeUndefined()
    const [url, init] = chamada(f)
    expect(url).toBe(`${BASE}/api/canais/c1`)
    expect(init?.method).toBe('DELETE')
  })

  it('enviar_logo faz PUT com os bytes e o Content-Type do arquivo', async () => {
    const f = mockarFetch({ corpo: { canal: canal() } })
    const arquivo = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })
    await expect(enviar_logo('c1', arquivo)).resolves.toEqual(canal())
    const [url, init] = chamada(f)
    expect(url).toBe(`${BASE}/api/canais/c1/logo`)
    expect(init?.method).toBe('PUT')
    expect(init?.body).toBe(arquivo)
    expect((init?.headers as Record<string, string>)['Content-Type']).toBe('image/png')
  })

  it('enviar_logo sem tipo usa application/octet-stream', async () => {
    const f = mockarFetch({ corpo: { canal: canal() } })
    await enviar_logo('c1', new Blob([new Uint8Array([1])]))
    expect((chamada(f)[1]?.headers as Record<string, string>)['Content-Type']).toBe('application/octet-stream')
  })

  it('vincular_referencias faz PUT com { ids }', async () => {
    const f = mockarFetch({ corpo: { canal: canal({ referencias: [] }) } })
    await vincular_referencias('c1', ['r1', 'r2'])
    const [url, init] = chamada(f)
    expect(url).toBe(`${BASE}/api/canais/c1/referencias`)
    expect(init?.method).toBe('PUT')
    expect(JSON.parse(String(init?.body))).toEqual({ ids: ['r1', 'r2'] })
  })

  it('listar_series faz GET /api/canais/:id/series e devolve as séries', async () => {
    const f = mockarFetch({ corpo: { series: [{ id: 'p1' }] } })
    await expect(listar_series('c1')).resolves.toEqual([{ id: 'p1' }])
    expect(chamada(f)[0]).toBe(`${BASE}/api/canais/c1/series`)
  })

  it('url_logo monta a URL com ?v= e, havendo token, ?t=', () => {
    expect(url_logo('c1')).toBe(`${BASE}/api/canais/c1/logo`)
    expect(url_logo('c1', 5)).toBe(`${BASE}/api/canais/c1/logo?v=5`)
    vi.stubGlobal('window', { gangoy: { token: 'abc' } })
    expect(url_logo('c1', 5)).toBe(`${BASE}/api/canais/c1/logo?v=5&t=abc`)
    expect(url_logo('c1')).toBe(`${BASE}/api/canais/c1/logo?t=abc`)
  })

  it('manda X-Gangoy-Token quando há token', async () => {
    vi.stubGlobal('window', { gangoy: { token: 'abc' } })
    const f = mockarFetch({ corpo: { canal: canal() } })
    await enviar_logo('c1', new Blob([new Uint8Array([1])], { type: 'image/webp' }))
    const headers = chamada(f)[1]?.headers as Record<string, string>
    expect(headers['X-Gangoy-Token']).toBe('abc')
    expect(headers['Content-Type']).toBe('image/webp')
  })
})

describe('store canais', () => {
  it('carregar_lista preenche a lista e controla carregando', async () => {
    mockarFetch({ corpo: { canais: [canal({ num_series: 0 })] } })
    const s = useCanaisStore()
    const p = s.carregar_lista()
    expect(s.carregando).toBe(true)
    await p
    expect(s.carregando).toBe(false)
    expect(s.lista).toEqual([canal({ num_series: 0 })])
    expect(s.erro).toBeNull()
  })

  it('erro da API vai para erro', async () => {
    mockarFetch({ corpo: { erro: 'Falhou.' }, status: 500 })
    const s = useCanaisStore()
    await s.carregar_lista()
    expect(s.erro).toBe('Falhou.')
    expect(s.carregando).toBe(false)
  })

  it('abrir carrega o canal em atual', async () => {
    mockarFetch({ corpo: { canal: canal({ referencias: [] }) } })
    const s = useCanaisStore()
    await s.abrir('c1')
    expect(s.atual).toEqual(canal({ referencias: [] }))
  })

  it('abrir com erro limpa atual e guarda erro', async () => {
    mockarFetch({ corpo: { erro: 'Canal não encontrado.' }, status: 404 })
    const s = useCanaisStore()
    await s.abrir('x')
    expect(s.atual).toBeNull()
    expect(s.erro).toBe('Canal não encontrado.')
  })

  it('criar devolve o canal e põe na lista com num_series 0', async () => {
    mockarFetch({ corpo: { canal: canal() }, status: 201 })
    const s = useCanaisStore()
    const novo = await s.criar({ nome: 'Canal Um' })
    expect(novo).toEqual(canal())
    expect(s.lista).toEqual([{ ...canal(), num_series: 0 }])
  })

  it('criar relança o erro (para o formulário mostrar) e guarda em erro', async () => {
    mockarFetch({ corpo: { erro: 'Nome obrigatório.' }, status: 400 })
    const s = useCanaisStore()
    await expect(s.criar({ nome: '' })).rejects.toThrow('Nome obrigatório.')
    expect(s.erro).toBe('Nome obrigatório.')
    expect(s.lista).toEqual([])
  })

  it('salvar atualiza atual e a linha da lista, preservando num_series e referencias', async () => {
    mockarFetch(
      { corpo: { canais: [canal({ num_series: 3 })] } },
      { corpo: { canal: canal({ referencias: [{ id: 'r1', nome: 'R', idioma: null, estado: 'pronta' }] }) } },
      { corpo: { canal: canal({ nome: 'Novo', referencias: [{ id: 'r1', nome: 'R', idioma: null, estado: 'pronta' }] }) } },
    )
    const s = useCanaisStore()
    await s.carregar_lista()
    await s.abrir('c1')
    await s.salvar('c1', { nome: 'Novo' })
    expect(s.atual?.nome).toBe('Novo')
    expect(s.atual?.referencias).toHaveLength(1)
    expect(s.lista[0]).toEqual(canal({ nome: 'Novo', num_series: 3 }))
  })

  it('trocar_logo envia o arquivo e atualiza atual e lista', async () => {
    const com_logo = { ...marca, logo: 'canais/c1/logo.png' }
    const f = mockarFetch(
      { corpo: { canais: [canal({ num_series: 1 })] } },
      { corpo: { canal: canal({ marca: com_logo, atualizado_em: 9, referencias: [] }) } },
    )
    const s = useCanaisStore()
    await s.carregar_lista()
    s.atual = canal({ referencias: [] }) as unknown as CanalDetalhado
    await s.trocar_logo('c1', new Blob([new Uint8Array([1])], { type: 'image/png' }))
    expect(chamada(f, 1)[0]).toBe(`${BASE}/api/canais/c1/logo`)
    expect(s.atual?.marca.logo).toBe('canais/c1/logo.png')
    expect(s.lista[0].marca.logo).toBe('canais/c1/logo.png')
    expect(s.lista[0].num_series).toBe(1)
  })

  it('vincular atualiza atual com as referências devolvidas', async () => {
    const refs = [{ id: 'r2', nome: 'Outra', idioma: 'en', estado: 'pronta' }]
    mockarFetch({ corpo: { canal: canal({ referencias: refs }) } })
    const s = useCanaisStore()
    await s.vincular('c1', ['r2'])
    expect(s.atual?.referencias).toEqual(refs)
  })

  it('excluir tira da lista e limpa atual se for o mesmo', async () => {
    mockarFetch(
      { corpo: { canais: [canal({ num_series: 0 }), canal({ id: 'c2', num_series: 0 })] } },
      { status: 204 },
    )
    const s = useCanaisStore()
    await s.carregar_lista()
    s.atual = canal({ referencias: [] }) as unknown as CanalDetalhado
    await s.excluir('c1')
    expect(s.lista.map((c) => c.id)).toEqual(['c2'])
    expect(s.atual).toBeNull()
  })
})
