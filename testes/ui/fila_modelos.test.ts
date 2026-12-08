// imagem-real-por-cena · 1.4 · Progresso de modelos na store da fila e cliente de /api/modelos.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { EventSourceFalso } from '../apoio/event_source_falso'
import { instalar_modelo, listar_modelos } from '../../frontend/src/api'
import { useFilaStore } from '../../frontend/src/stores/fila'

const BASE = 'http://127.0.0.1:8787'

beforeEach(() => {
  setActivePinia(createPinia())
  EventSourceFalso.reiniciar()
  vi.stubGlobal('EventSource', EventSourceFalso)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('store da fila · progresso_modelos', () => {
  it('modelo_progresso atualiza fase, bytes e total por id', () => {
    const fila = useFilaStore()
    fila.conectar()
    const fonte = EventSourceFalso.instancias[0]
    fonte.emitir('modelo_progresso', { id: 'sdxl', fase: 'baixando', bytes: 10, total: 100 })
    expect(fila.progresso_modelos.sdxl).toMatchObject({ fase: 'baixando', bytes: 10, total: 100 })
    fonte.emitir('modelo_progresso', { id: 'sdxl', fase: 'erro', erro: 'falhou', sugestao: 'tente de novo' })
    expect(fila.progresso_modelos.sdxl).toMatchObject({ fase: 'erro', erro: 'falhou', sugestao: 'tente de novo' })
  })
})

describe('api · modelos', () => {
  it('listar_modelos e instalar_modelo usam API_BASE', async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      statusText: '',
      json: async () => (url.endsWith('/catalogo') ? { modelos: [{ id: 'sdxl' }] } : { id: 'sdxl', estado: 'baixando' }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await listar_modelos()).toEqual([{ id: 'sdxl' }])
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}/api/modelos/catalogo`)
    expect(await instalar_modelo('sdxl')).toEqual({ id: 'sdxl', estado: 'baixando' })
    expect(fetchMock.mock.calls[1][0]).toBe(`${BASE}/api/modelos/sdxl/instalar`)
    expect((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].method).toBe('POST')
  })
})
