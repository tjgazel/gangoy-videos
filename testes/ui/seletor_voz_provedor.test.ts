// vozes-padrao · 4.4 · Seletor de voz só com o VoxCPM2 (spec telas-projeto — "Filtro e ordem",
// "Etiquetas", "Ouvir uma opção da lista" e "Alerta sem bloqueio"): sem chip de provedor.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import SeletorVoz from '../../frontend/src/componentes/voz/seletor_voz.vue'
import { limpar_cache_previas } from '../../frontend/src/componentes/voz/previa_voz'
import type { VozSeletor } from '../../frontend/src/componentes/voz/ordem_vozes'

interface ElementoDom { click(): void; textContent: string | null }
const doc = (globalThis as unknown as { document: { body: unknown; querySelectorAll(s: string): ArrayLike<ElementoDom> } }).document
const textos = (sel: string) => Array.from(doc.querySelectorAll(sel)).map((e) => e.textContent?.trim())

const { previa_voz } = vi.hoisted(() => ({ previa_voz: vi.fn() }))
vi.mock('../../frontend/src/api', async (original) => ({
  ...(await original<object>()),
  previa_voz,
}))

const play = vi.fn(async () => {})
class AudioFalso {
  src = ''
  play = play
  pause = vi.fn()
}

beforeEach(() => {
  limpar_cache_previas()
  previa_voz.mockReset().mockResolvedValue(new Blob(['x']))
  play.mockClear()
  vi.stubGlobal('Audio', AudioFalso)
  URL.createObjectURL = vi.fn(() => 'blob:falso')
})

const v = (id: string, genero: VozSeletor['genero'], extra: Partial<VozSeletor> = {}): VozSeletor => ({ id, nome: id, genero, ...extra })

function abrir(props: Record<string, unknown>) {
  return montar(SeletorVoz, { props: { label: 'Voz', ...props }, attachTo: doc.body } as never)
}

async function abrir_lista(props: Record<string, unknown>) {
  const w = abrir(props)
  await w.get('.v-field').trigger('mousedown')
  await flushPromises()
  return w
}

describe('seletor_voz: lista', () => {
  it('Filtro e ordem: a lista do componente segue o cenário da spec', async () => {
    const items: VozSeletor[] = [
      v('voxcpm/minha_voz', 'feminino', { origem: 'design', padrao: false }),
      v('voxcpm/padrao-adulto_f1', 'feminino', { origem: 'design', padrao: true }),
      v('voxcpm/padrao-crianca_f1', 'feminino', { origem: 'design', padrao: true }),
      v('voxcpm/padrao-adulto_m1', 'masculino', { origem: 'design', padrao: true }),
    ]
    const w = await abrir_lista({ modelValue: 'voxcpm/padrao-adulto_m1', items, genero: 'feminino' })
    expect(textos('.v-list-item-title')).toEqual([
      'voxcpm/padrao-crianca_f1', 'voxcpm/padrao-adulto_f1', 'voxcpm/minha_voz', 'voxcpm/padrao-adulto_m1',
    ])
    w.unmount()
  })

  it('Etiquetas: "Padrão" e "Idoso", "Design" e "Clonada", sem chip de provedor', async () => {
    const items: VozSeletor[] = [
      v('voxcpm/padrao-idoso_m1', 'masculino', { origem: 'design', padrao: true, faixa_etaria: 'idoso', provedor: 'voxcpm' }),
      v('voxcpm/lia', 'feminino', { origem: 'design', padrao: false, provedor: 'voxcpm' }),
      v('voxcpm/eu', 'feminino', { origem: 'clonada', padrao: false, provedor: 'voxcpm' }),
    ]
    const w = await abrir_lista({ modelValue: null, items })
    expect(textos('.v-list-item-title')).toEqual(['voxcpm/padrao-idoso_m1', 'voxcpm/eu', 'voxcpm/lia'])
    expect(textos('[data-testid="origem-voz"]')).toEqual(['Padrão', 'Clonada', 'Design'])
    expect(textos('[data-testid="faixa-voz"]')).toEqual(['Idoso'])
    expect(doc.querySelectorAll('[data-testid="provedor-voz"]').length).toBe(0)
    w.unmount()
  })

  it('Ouvir uma opção da lista: prévia com o id qualificado, sem mudar a seleção', async () => {
    const items: VozSeletor[] = [
      v('voxcpm/padrao-adulto_f1', 'feminino', { padrao: true }),
      v('voxcpm/padrao-idoso_f1', 'feminino', { padrao: true }),
    ]
    const w = await abrir_lista({ modelValue: 'voxcpm/padrao-adulto_f1', items })
    const botoes = Array.from(doc.querySelectorAll('[data-testid="previa-opcao"]'))
    const i = textos('.v-list-item-title').indexOf('voxcpm/padrao-idoso_f1')
    botoes[i].click()
    await flushPromises()
    expect(previa_voz).toHaveBeenCalledWith('voxcpm/padrao-idoso_f1')
    expect(play).toHaveBeenCalledTimes(1)
    expect(w.emitted('update:modelValue')).toBeUndefined()
    expect((w.props() as { modelValue: unknown }).modelValue).toBe('voxcpm/padrao-adulto_f1')
    w.unmount()
  })
})

describe('seletor_voz: alerta de troca', () => {
  const dono = { chave: 'p-lia', nome: 'Lia' }
  const uso = [{ dono: 'p-lia', nome: 'Lia', voz: 'voxcpm/padrao-adulto_f1', episodios_com_audio: [1], vozes_do_audio: ['voxcpm/padrao-adulto_f1'] }]
  const items = [v('voxcpm/padrao-adulto_f1', 'feminino'), v('voxcpm/padrao-adulto_f2', 'feminino')]

  it('Alerta sem bloqueio: cita o episódio 1 e as cenas desatualizadas, e a troca é emitida', async () => {
    const w = abrir({ modelValue: 'voxcpm/padrao-adulto_f1', items, dono, uso })
    expect(w.find('[data-testid="alerta-continuidade"]').exists()).toBe(false)
    w.findComponent({ name: 'VSelect' }).vm.$emit('update:modelValue', 'voxcpm/padrao-adulto_f2')
    expect(w.emitted('update:modelValue')).toEqual([['voxcpm/padrao-adulto_f2']])
    await w.setProps({ modelValue: 'voxcpm/padrao-adulto_f2' })
    expect(w.get('[data-testid="alerta-continuidade"]').text()).toBe(
      'Lia já fala com outra voz no episódio 1. Trocar muda a voz que o público já conhece. '
      + 'As cenas com áudio ficarão desatualizadas e precisarão ser geradas de novo.',
    )
    w.unmount()
  })

  it('id sem prefixo e id qualificado são a mesma voz: sem alerta e sem troca', () => {
    const w = abrir({ modelValue: 'padrao-adulto_f1', items, dono, uso })
    expect(w.find('[data-testid="alerta-continuidade"]').exists()).toBe(false)
    w.findComponent({ name: 'VSelect' }).vm.$emit('update:modelValue', 'voxcpm/padrao-adulto_f1')
    expect(w.emitted('update:modelValue')).toBeUndefined()
    w.unmount()
  })
})
