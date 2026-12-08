// voz-provedores · 2.1 · Cliente da API: catálogo unificado, prévia com texto e custo da voz.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  custo_voz,
  listar_catalogo_vozes,
  listar_vozes,
  previa_voz,
  type CatalogoVozes,
  type CustoVoz,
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
          id: 'kokoro/pf_dora',
          provedor: 'kokoro',
          voice_id: 'pf_dora',
          nome: 'Dora',
          idioma: 'pt-BR',
          genero: 'feminino',
          faixa_etaria: 'adulto',
          origem: 'original',
          disponivel: true,
          custo_creditos_por_caractere: 0,
          modelo_padrao: 'kokoro',
        },
      ],
      avisos: ['O ElevenLabs não está configurado.'],
    }
    const fetchMock = mockarFetch(corpo)

    await expect(listar_catalogo_vozes()).resolves.toEqual(corpo)
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/vozes`, undefined)
  })
})

describe('listar_vozes', () => {
  it('continua desembrulhando a lista antiga de vozes', async () => {
    vi.stubGlobal('window', {})
    const vozes = [{ id: 'kokoro/pf_dora', nome: 'Dora', faixa_etaria: 'adulto' }]
    const fetchMock = mockarFetch({ vozes })

    await expect(listar_vozes()).resolves.toEqual(vozes)
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/vozes`, undefined)
  })
})

describe('previa_voz', () => {
  it('sem texto envia { voz } e devolve o áudio como Blob', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch(undefined)

    const audio = await previa_voz('kokoro/pf_dora')

    expect(audio).toBeInstanceOf(Blob)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${BASE}/api/vozes/previa`)
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ voz: 'kokoro/pf_dora' }))
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json' })
  })

  it('com texto envia { voz, texto } e devolve o áudio como Blob', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch(undefined)

    const audio = await previa_voz('eleven/abc123', 'Bom dia, viajante.')

    expect(audio).toBeInstanceOf(Blob)
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(init.body).toBe(JSON.stringify({ voz: 'eleven/abc123', texto: 'Bom dia, viajante.' }))
  })
})

describe('custo_voz', () => {
  const custo = {
    mes: '2026-12',
    previsto: { caracteres: 1200, por_provedor: { kokoro: 900, eleven: 300 }, creditos: 300, reais: 1.5 },
    realizado: { caracteres: 400, creditos: 100, reais: 0.5 },
    cota: { creditos: 1000, restante: 900, percentual: 10, alerta: false },
  }

  it('sem mês não põe query e devolve previsto, realizado e cota', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch(custo)

    await expect(custo_voz('p1')).resolves.toEqual(custo)
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/voz/custo`, undefined)
  })

  it('com mês envia ?mes=2026-12', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = mockarFetch(custo)

    await expect(custo_voz('p1', '2026-12')).resolves.toEqual(custo)
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/voz/custo?mes=2026-12`, undefined)
  })
})

describe('tipos do catálogo', () => {
  it('usa os tipos novos sem any', () => {
    const provedor: ProvedorVoz = 'eleven'
    const origem: OrigemVoz = 'clonada'
    const voz: VozCatalogo = {
      id: 'eleven/abc123',
      provedor,
      voice_id: 'abc123',
      nome: 'Ana',
      idioma: null,
      genero: 'feminino',
      faixa_etaria: 'adulto',
      origem,
      disponivel: true,
      custo_creditos_por_caractere: 1,
      modelo_padrao: 'eleven_multilingual_v2',
    }
    const catalogo: CatalogoVozes = { vozes: [voz], avisos: [] }
    const custo: CustoVoz = {
      mes: '2026-12',
      previsto: { caracteres: 0, por_provedor: { kokoro: 0, eleven: 0, voxcpm: 0 }, creditos: 0, reais: 0 },
      realizado: { caracteres: 0, creditos: 0, reais: 0 },
      previas: { caracteres: 0, creditos: 0, reais: 0 },
      cota: { creditos: 0, usados: 0, restante: 0, percentual: 0, alerta: false },
    }

    expect(catalogo.vozes[0]?.id).toBe('eleven/abc123')
    expect(custo.cota.alerta).toBe(false)
  })
})
