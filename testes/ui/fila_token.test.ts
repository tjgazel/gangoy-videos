// endurecer-app · 4.2 · A stream de eventos leva o token de sessão na query `t`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { EventSourceFalso } from '../apoio/event_source_falso'
import { useFilaStore } from '../../frontend/src/stores/fila'

const BASE = 'http://127.0.0.1:8787'

beforeEach(() => {
  setActivePinia(createPinia())
  EventSourceFalso.reiniciar()
  vi.stubGlobal('EventSource', EventSourceFalso)
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete (globalThis as unknown as { window: { gangoy?: unknown } }).window.gangoy
})

describe('store da fila · token', () => {
  it('abre_o_eventsource_com_t', () => {
    ;(globalThis as unknown as { window: { gangoy?: unknown } }).window.gangoy = { token: 'X' }
    useFilaStore().conectar()
    expect(EventSourceFalso.instancias[0]?.url).toBe(`${BASE}/api/eventos?t=X`)
  })

  it('sem_token_mantem_a_url_de_antes', () => {
    useFilaStore().conectar()
    expect(EventSourceFalso.instancias[0]?.url).toBe(`${BASE}/api/eventos`)
  })
})
