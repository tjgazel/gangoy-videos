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
  { id: 'voxcpm/padrao-adulto_f1', nome: 'Dora' },
  { id: 'voxcpm/mistura_lia', nome: 'Dora e Sara' },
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
      props: { modelValue: 'voxcpm/padrao-adulto_f1', items, label: 'Voz' },
      attachTo: doc.body,
    } as never)
    await wrapper.get('.v-field').trigger('mousedown')
    await flushPromises()
    const chips = Array.from(doc.querySelectorAll('[data-testid="origem-voz"]')).map((c) => c.textContent?.trim())
    // vozes-padrao · 4.4 · Voz padrão (pelo id) e voz do usuário sem origem (Design).
    expect(chips).toEqual(['Padrão', 'Design'])
    wrapper.unmount()
  })

  it('ouve_uma_opcao_da_lista', async () => {
    const wrapper = montar(SeletorVoz, {
      props: { modelValue: 'voxcpm/padrao-adulto_f1', items, label: 'Voz' },
      attachTo: doc.body,
    } as never)
    await wrapper.get('.v-field').trigger('mousedown')
    await flushPromises()
    const botoes = Array.from(doc.querySelectorAll('[data-testid="previa-opcao"]'))
    expect(botoes).toHaveLength(2)
    botoes[1].click()
    await flushPromises()
    expect(previa_voz).toHaveBeenCalledWith('voxcpm/mistura_lia')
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
    const wrapper = montar(SeletorVoz, { props: { modelValue: 'voxcpm/padrao-adulto_f1', items, label: 'Voz' } })
    await wrapper.get('[data-testid="ouvir-voz"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="ouvir-voz"]').trigger('click')
    await flushPromises()
    expect(previa_voz).toHaveBeenCalledTimes(1)
    expect(play).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })
})

// voz-exclusiva-personagem · 5.3 · Voz em uso por outro personagem ou pelo narrador fica desativada.
describe('seletor_voz — voz em uso no projeto', () => {
  const tres = [
    { id: 'voxcpm/padrao-adulto_f1', nome: 'Dora' },
    { id: 'voxcpm/mistura_lia', nome: 'Dora e Sara' },
    { id: 'voxcpm/padrao-narrador_m1', nome: 'Narrador' },
  ]
  type Opcao = ElementoClicavel & { classList: { contains(c: string): boolean } }

  async function abrir(props: Record<string, unknown>) {
    const wrapper = montar(SeletorVoz, { props: { items: tres, label: 'Voz', ...props }, attachTo: doc.body } as never)
    await wrapper.get('.v-field').trigger('mousedown')
    await flushPromises()
    const opcoes = Array.from(doc.querySelectorAll('.v-overlay .v-list-item')) as unknown as Opcao[]
    return { wrapper, opcoes }
  }

  it('voz de outro personagem e do narrador desativadas com o dono', async () => {
    const { wrapper, opcoes } = await abrir({
      modelValue: 'voxcpm/mistura_lia',
      // Ids sem prefixo também valem.
      em_uso: { 'padrao-adulto_f1': 'em uso por Ana', 'voxcpm/padrao-narrador_m1': 'em uso pelo narrador' },
    })
    expect(opcoes).toHaveLength(3)
    const de = (nome: string) =>
      opcoes.find((o) => o.textContent?.includes(nome) && (nome !== 'Dora' || !o.textContent.includes('Sara'))) as Opcao
    expect(de('Dora').classList.contains('v-list-item--disabled')).toBe(true)
    expect(de('Dora').textContent).toContain('em uso por Ana')
    expect(de('Narrador').classList.contains('v-list-item--disabled')).toBe(true)
    expect(de('Narrador').textContent).toContain('em uso pelo narrador')
    // A voz atual do próprio personagem continua selecionável.
    expect(de('Dora e Sara').classList.contains('v-list-item--disabled')).toBe(false)
    expect(de('Dora e Sara').textContent).not.toContain('em uso')
    wrapper.unmount()
  })

  it('a voz atual do próprio personagem segue selecionável mesmo no mapa', async () => {
    const { wrapper, opcoes } = await abrir({
      modelValue: 'padrao-adulto_f1',
      em_uso: { 'voxcpm/padrao-adulto_f1': 'em uso por Ana' },
    })
    const dora = opcoes.find((o) => o.textContent?.includes('Dora') && !o.textContent.includes('Sara')) as Opcao
    expect(dora.classList.contains('v-list-item--disabled')).toBe(false)
    expect(dora.textContent).not.toContain('em uso por')
    wrapper.unmount()
  })

  it('sem em_uso nada muda', async () => {
    const { wrapper, opcoes } = await abrir({ modelValue: 'voxcpm/mistura_lia' })
    expect(opcoes.some((o) => o.classList.contains('v-list-item--disabled'))).toBe(false)
    expect(doc.querySelectorAll('[data-testid="em-uso"]')).toHaveLength(0)
    wrapper.unmount()
  })
})
