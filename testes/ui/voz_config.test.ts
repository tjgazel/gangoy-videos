// voz-e-montagem-na-tela · 2.2 · voz_config: salvar por prop, rollback ao falhar (D2).
import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import VozConfig from '../../frontend/src/componentes/voz/voz_config.vue'
import SeletorVoz from '../../frontend/src/componentes/voz/seletor_voz.vue'

// vozes-padrao · 4.5 · A configuração lê o estado das vozes padrão ao montar.
const api = vi.hoisted(() => ({
  obter_vozes_padrao: vi.fn(async () => ({ faltam: 0, aviso: null })),
  restaurar_vozes_padrao: vi.fn(),
  fechar_aviso_vozes_padrao: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)

const vozes = [
  { id: 'voxcpm/padrao-adulto_f1', nome: 'Dora' },
  { id: 'voxcpm/padrao-adulto_m1', nome: 'Alex' },
]
const personagens = [
  { id: 'c1', projeto_id: 'p1', nome: 'Lia', descricao_visual: '', voz: 'voxcpm/padrao-adulto_m1' },
  { id: 'c2', projeto_id: 'p1', nome: 'Davi', descricao_visual: '', voz: null },
]

function props(extra: Record<string, unknown> = {}) {
  return {
    modo: 'narrado',
    voz_narrador: 'voxcpm/padrao-adulto_f1',
    personagens,
    vozes,
    salvar_modo: vi.fn(async () => {}),
    salvar_voz_narrador: vi.fn(async () => {}),
    salvar_voz_personagem: vi.fn(async () => {}),
    ...extra,
  }
}

describe('voz_config', () => {
  it('rollback_modo_em_erro', async () => {
    const salvar_modo = vi.fn(async () => {
      throw new Error('Falha ao salvar o modo')
    })
    const wrapper = montar(VozConfig, { props: props({ salvar_modo }) })
    const radio_personagens = wrapper.get('input[type="radio"][value="personagens"]')
    await radio_personagens.setValue(true)
    await flushPromises()
    expect(salvar_modo).toHaveBeenCalledWith('personagens')
    expect((wrapper.get('input[type="radio"][value="narrado"]').element as unknown as { checked: boolean }).checked).toBe(true)
    expect((wrapper.get('input[type="radio"][value="personagens"]').element as unknown as { checked: boolean }).checked).toBe(false)
    expect(wrapper.get('[data-testid="erro-config"]').text()).toContain('Falha ao salvar o modo')
    wrapper.unmount()
  })

  it('rollback_voz_narrador_em_erro', async () => {
    const salvar_voz_narrador = vi.fn(async () => {
      throw new Error('Falha ao salvar a voz')
    })
    const wrapper = montar(VozConfig, { props: props({ salvar_voz_narrador }) })
    const seletor = wrapper.getComponent({ name: 'VSelect' })
    seletor.vm.$emit('update:modelValue', 'voxcpm/padrao-adulto_m1')
    await flushPromises()
    expect(salvar_voz_narrador).toHaveBeenCalledWith('voxcpm/padrao-adulto_m1')
    expect(seletor.props('modelValue')).toBe('voxcpm/padrao-adulto_f1')
    expect(wrapper.get('[data-testid="erro-config"]').text()).toContain('Falha ao salvar a voz')
    wrapper.unmount()
  })

  it('mostra_voz_por_personagem_no_modo_personagens', async () => {
    const salvar_voz_personagem = vi.fn(async () => {
      throw new Error('Falha ao salvar a voz de Lia')
    })
    const wrapper = montar(VozConfig, { props: props({ modo: 'personagens', salvar_voz_personagem }) })
    // O narrador também fala no modo personagens: o seletor dele vem primeiro, depois um por personagem.
    expect(wrapper.find('[data-testid="select-voz-narrador"]').exists()).toBe(true)
    const seletores = wrapper.findAllComponents({ name: 'VSelect' })
    expect(seletores).toHaveLength(3)
    expect(seletores[1]!.props('modelValue')).toBe('voxcpm/padrao-adulto_m1')
    seletores[1]!.vm.$emit('update:modelValue', 'voxcpm/padrao-adulto_f1')
    await flushPromises()
    expect(salvar_voz_personagem).toHaveBeenCalledWith('c1', 'voxcpm/padrao-adulto_f1')
    // rollback: volta ao valor anterior e avisa
    expect(wrapper.findAllComponents({ name: 'VSelect' })[1]!.props('modelValue')).toBe('voxcpm/padrao-adulto_m1')
    expect(wrapper.get('[data-testid="erro-config"]').text()).toContain('Falha ao salvar a voz de Lia')
    wrapper.unmount()
  })

  it('usa_seletor_voz_no_narrador_e_nos_personagens', () => {
    const n = montar(VozConfig, { props: props() })
    expect(n.findAllComponents(SeletorVoz)).toHaveLength(1)
    expect(n.find('[data-testid="ouvir-voz"]').exists()).toBe(true)
    n.unmount()
    const p = montar(VozConfig, { props: props({ modo: 'personagens' }) })
    expect(p.findAllComponents(SeletorVoz)).toHaveLength(3)
    expect(p.findAll('[data-testid="ouvir-voz"]')).toHaveLength(3)
    p.unmount()
  })

  it('narrador_salva_a_voz_no_modo_personagens', async () => {
    const salvar_voz_narrador = vi.fn(async () => {})
    const wrapper = montar(VozConfig, { props: props({ modo: 'personagens', salvar_voz_narrador }) })
    wrapper.findAllComponents({ name: 'VSelect' })[0]!.vm.$emit('update:modelValue', 'voxcpm/padrao-idoso_m1')
    await flushPromises()
    expect(salvar_voz_narrador).toHaveBeenCalledWith('voxcpm/padrao-idoso_m1')
    wrapper.unmount()
  })
})
