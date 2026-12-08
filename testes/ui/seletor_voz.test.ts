// vozes-femininas · 3.2 · seletor_voz: prévia por opção, botão Ouvir e cache.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import SeletorVoz from '../../frontend/src/componentes/voz/seletor_voz.vue'
import { limpar_cache_previas } from '../../frontend/src/componentes/voz/previa_voz'

// O tsconfig dos testes não tem a lib DOM: o documento do happy-dom vem tipado por aqui.
interface ElementoClicavel { click(): void; textContent: string | null }
const doc = (globalThis as unknown as { document: { body: unknown; querySelectorAll(s: string): ArrayLike<ElementoClicavel> } }).document

const { previa_voz } = vi.hoisted(() => ({ previa_voz: vi.fn() }))
vi.mock('../../frontend/src/api', async (original) => ({
  ...(await original<object>()),
  previa_voz,
}))

const play = vi.fn(async () => {})
const pause = vi.fn()
class AudioFalso {
  src = ''
  play = play
  pause = pause
}

const items = [
  { id: 'pf_dora', nome: 'Dora' },
  { id: 'pf_dora:60+if_sara:40', nome: 'Dora e Sara' },
]

beforeEach(() => {
  limpar_cache_previas()
  previa_voz.mockReset().mockResolvedValue(new Blob(['x']))
  play.mockClear()
  pause.mockClear()
  vi.stubGlobal('Audio', AudioFalso)
  URL.createObjectURL = vi.fn(() => 'blob:falso')
})

describe('seletor_voz', () => {
  it('etiqueta_de_origem_em_cada_opcao', async () => {
    const wrapper = montar(SeletorVoz, {
      props: { modelValue: 'pf_dora', items, label: 'Voz' },
      attachTo: doc.body,
    } as never)
    await wrapper.get('.v-field').trigger('mousedown')
    await flushPromises()
    const chips = Array.from(doc.querySelectorAll('[data-testid="origem-voz"]')).map((c) => c.textContent?.trim())
    expect(chips).toEqual(['Original', 'Mistura'])
    const idiomas = Array.from(doc.querySelectorAll('[data-testid="idioma-voz"]')).map((c) => c.textContent?.trim())
    expect(idiomas).toEqual(['Português', 'Português'])
    wrapper.unmount()
  })

  it('ouve_uma_opcao_da_lista', async () => {
    const wrapper = montar(SeletorVoz, {
      props: { modelValue: 'pf_dora', items, label: 'Voz' },
      attachTo: doc.body,
    } as never)
    await wrapper.get('.v-field').trigger('mousedown')
    await flushPromises()
    const botoes = Array.from(doc.querySelectorAll('[data-testid="previa-opcao"]'))
    expect(botoes).toHaveLength(2)
    botoes[1].click()
    await flushPromises()
    expect(previa_voz).toHaveBeenCalledWith('pf_dora:60+if_sara:40')
    expect(play).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    wrapper.unmount()
  })

  it('sem_voz_ouvir_desabilitado', () => {
    const wrapper = montar(SeletorVoz, { props: { modelValue: null, items, label: 'Voz' } })
    expect(wrapper.get('[data-testid="ouvir-voz"]').attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })

  it('cache_da_previa', async () => {
    const wrapper = montar(SeletorVoz, { props: { modelValue: 'pf_dora', items, label: 'Voz' } })
    await wrapper.get('[data-testid="ouvir-voz"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="ouvir-voz"]').trigger('click')
    await flushPromises()
    expect(previa_voz).toHaveBeenCalledTimes(1)
    expect(play).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })
})
