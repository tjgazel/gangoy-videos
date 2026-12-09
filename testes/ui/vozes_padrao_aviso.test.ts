// vozes-padrao · 4.5 · Aviso e restauração das vozes padrão na configuração de voz (spec telas-projeto —
// "Restaurar pela tela" e "Fechar o aviso").
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

const api = vi.hoisted(() => ({
  obter_vozes_padrao: vi.fn(),
  restaurar_vozes_padrao: vi.fn(),
  fechar_aviso_vozes_padrao: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)

import VozConfig from '../../frontend/src/componentes/voz/voz_config.vue'

function props() {
  return {
    modo: 'narrado',
    voz_narrador: 'voxcpm/padrao-narrador_f',
    personagens: [],
    vozes: [{ id: 'voxcpm/padrao-narrador_f', nome: 'Narradora' }],
    salvar_modo: vi.fn(async () => {}),
    salvar_voz_narrador: vi.fn(async () => {}),
    salvar_voz_personagem: vi.fn(async () => {}),
  }
}

const desabilitado = (w: ReturnType<typeof montar>, sel: string): boolean => w.get(sel).attributes('disabled') !== undefined

beforeEach(() => {
  vi.clearAllMocks()
  api.restaurar_vozes_padrao.mockResolvedValue([{ id: 'padrao-adulto_f1' }])
  api.fechar_aviso_vozes_padrao.mockResolvedValue(undefined)
})

describe('vozes padrão na configuração de voz', () => {
  it('Restaurar pela tela: chama a restauração, recarrega a lista e o botão fica desabilitado', async () => {
    api.obter_vozes_padrao.mockResolvedValue({ faltam: 1, aviso: 'visto' })
    const w = montar(VozConfig, { props: props() })
    await flushPromises()
    const sel = '[data-testid="btn-restaurar-vozes-padrao"]'
    expect(w.get(sel).text()).toBe('Restaurar vozes padrão')
    expect(desabilitado(w, sel)).toBe(false)
    expect(w.find('[data-testid="aviso-vozes-padrao"]').exists()).toBe(false)

    await w.get(sel).trigger('click')
    await flushPromises()
    expect(api.restaurar_vozes_padrao).toHaveBeenCalledTimes(1)
    expect(w.emitted('vozes-alteradas')).toHaveLength(1)
    expect(desabilitado(w, sel)).toBe(true)
    w.unmount()
  })

  it('sem voz padrão faltando, o botão nasce desabilitado', async () => {
    api.obter_vozes_padrao.mockResolvedValue({ faltam: 0, aviso: null })
    const w = montar(VozConfig, { props: props() })
    await flushPromises()
    expect(desabilitado(w, '[data-testid="btn-restaurar-vozes-padrao"]')).toBe(true)
    w.unmount()
  })

  it('Fechar o aviso: marca como visto pela API e o aviso some', async () => {
    api.obter_vozes_padrao.mockResolvedValue({ faltam: 0, aviso: 'pendente' })
    const w = montar(VozConfig, { props: props() })
    await flushPromises()
    expect(w.get('[data-testid="aviso-vozes-padrao"]').text()).toContain('As 14 vozes padrão estão prontas para usar.')

    await w.get('[data-testid="fechar-aviso-vozes-padrao"]').trigger('click')
    await flushPromises()
    expect(api.fechar_aviso_vozes_padrao).toHaveBeenCalledTimes(1)
    expect(w.find('[data-testid="aviso-vozes-padrao"]').exists()).toBe(false)
    w.unmount()
  })
})
