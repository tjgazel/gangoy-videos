// voz-provedores · 2.1 · Cliente da API: catálogo unificado e prévia com texto.
// vozes-padrao · 4.1/4.5 · Só o VoxCPM2 (sem custo) e as rotas das vozes padrão.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fechar_aviso_vozes_padrao,
  listar_catalogo_vozes,
  listar_vozes,
  obter_vozes_padrao,
  previa_voz,
  restaurar_vozes_padrao,
  type CatalogoVozes,
  type OrigemVoz,
  type ProvedorVoz,
  type VozCatalogo,
} from '../../frontend/src/api'

const BASE = 'http://127.0.0.1:8787'

function mockarFetch(corpo: unknown, ok = true, status = 200, statusText = '') {
  const fetchMock = vi.fn(async () => ({
    ok,
    status,
    statusText,
    json: async () => corpo,
    blob: async () => new Blob([Uint8Array.from([82, 73, 70, 70])], { type: 'audio/wav' }),
  }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('listar_catalogo_vozes', () => {
  it('faz GET em /api/vozes e devolve vozes e avisos', async () => {
    vi.stubGlobal('window', {})
    const corpo = {
      vozes: [
        {
          id: 'voxcpm/padrao-adulto_f1',
          provedor: 'voxcpm',
          voice_id: 'padrao-adulto_f1',
          nome: 'Mulher determinada',
          idioma: 'pt-BR',
          genero: 'feminino',
          faixa_etaria: 'adulto',
          origem: 'design',
          padrao: true,
          disponivel: true,
        },
      ],
      avisos: [],
    }
    const fetchMock = mockarFetch(corpo)

    await expect(listar_catalogo_vozes()).resolves.toEqual(corpo)
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/vozes`, undefined)
  })
})

describe('listar_vozes', () => {
  it('continua desembrulhando a lista antiga de vozes', async () => {
    vi.stubGlobal('window', {})
    const vozes = [{ id: 'voxcpm/padrao-adulto_f1', nome: 'Dora', faixa_etaria: 'adulto' }]
    const fetchMock = mockarFetch({ vozes })

    await expect(listar_vozes()).resolves.toEqual(vozes)
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/vozes`, undefined)
  })
})

describe('previa_voz', () => {
  it('sem texto envia { voz } e devolve o áudio como Blob', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch(undefined)

    const audio = await previa_voz('voxcpm/padrao-adulto_f1')

    expect(audio).toBeInstanceOf(Blob)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/vozes/previa`)
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ voz: 'voxcpm/padrao-adulto_f1' }))
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json' })
  })

  it('com texto envia { voz, texto } e devolve o áudio como Blob', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch(undefined)

    const audio = await previa_voz('voxcpm/lia', 'Bom dia, viajante.')

    expect(audio).toBeInstanceOf(Blob)
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(init.body).toBe(JSON.stringify({ voz: 'voxcpm/lia', texto: 'Bom dia, viajante.' }))
  })
})

describe('vozes padrão', () => {
  it('obter_vozes_padrao faz GET e devolve faltam e aviso', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch({ faltam: 2, aviso: 'pendente' })
    await expect(obter_vozes_padrao()).resolves.toEqual({ faltam: 2, aviso: 'pendente' })
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/vozes-locais/padrao`, undefined)
  })

  it('restaurar_vozes_padrao faz POST e desembrulha as vozes', async () => {
    vi.stubGlobal('window', {})
    const vozes = [{ id: 'padrao-adulto_f1' }]
    const fetchMock = mockarFetch({ vozes })
    await expect(restaurar_vozes_padrao()).resolves.toEqual(vozes)
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/vozes-locais/padrao/restaurar`, { method: 'POST' })
  })

  it('fechar_aviso_vozes_padrao faz PUT e aceita o 204', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch(undefined, true, 204)
    await expect(fechar_aviso_vozes_padrao()).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/vozes-locais/padrao/aviso`, { method: 'PUT' })
  })
})

describe('tipos do catálogo', () => {
  it('usa os tipos novos sem any', () => {
    const provedor: ProvedorVoz = 'voxcpm'
    const origem: OrigemVoz = 'clonada'
    const voz: VozCatalogo = {
      id: 'voxcpm/lia',
      provedor,
      voice_id: 'lia',
      nome: 'Lia',
      idioma: null,
      genero: 'feminino',
      faixa_etaria: 'adulto',
      origem,
      padrao: false,
      disponivel: true,
    }
    const catalogo: CatalogoVozes = { vozes: [voz], avisos: [] }

    expect(catalogo.vozes[0]?.id).toBe('voxcpm/lia')
  })
})
