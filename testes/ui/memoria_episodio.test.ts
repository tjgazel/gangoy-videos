// episodio-concluido-e-continuacao · 2.3 · memória da história no card do episódio.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { criar_vuetify } from '../../frontend/src/vuetify'

const api = vi.hoisted(() => ({ salvar_memoria: vi.fn() }))
vi.mock('../../frontend/src/api', () => api)

import MemoriaEpisodio from '../../frontend/src/componentes/projeto/memoria_episodio.vue'

function montar(props: Record<string, unknown> = {}) {
  return mount(MemoriaEpisodio, {
    props: { projeto_id: 'p1', numero: 1, memoria: 'texto antigo', escrevendo: false, ...props } as never,
    global: { plugins: [criar_vuetify()] },
  })
}

describe('memoria_episodio', () => {
  it('Editar a memória: muda, salva e emite `salvo`', async () => {
    api.salvar_memoria.mockReset().mockResolvedValue({ episodio: {} })
    const wrapper = montar()
    const botao = () => wrapper.find('[data-testid="btn-salvar-memoria"]')
    expect(botao().attributes('disabled')).toBeDefined()
    await wrapper.find('[data-testid="campo-memoria"] textarea').setValue('texto novo')
    expect(botao().attributes('disabled')).toBeUndefined()
    await botao().trigger('click')
    await flushPromises()
    expect(api.salvar_memoria).toHaveBeenCalledWith('p1', 1, 'texto novo')
    expect(wrapper.emitted('salvo')).toHaveLength(1)
    wrapper.unmount()
  })

  it('Escrevendo a memória… enquanto o job roda, sem o campo', () => {
    const wrapper = montar({ memoria: null, escrevendo: true })
    expect(wrapper.find('[data-testid="memoria-escrevendo"]').text()).toContain('Escrevendo a memória…')
    expect(wrapper.find('[data-testid="campo-memoria"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
