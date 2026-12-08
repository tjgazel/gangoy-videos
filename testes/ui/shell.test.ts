// Tarefa 3.1 · rail de navegação e topo com breadcrumb e chip de GPU (shell-workspace).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { defineComponent, h, type Component } from 'vue'
import { VApp } from 'vuetify/components'
import { montar } from './montar'

const GPU = {
  nome: 'RTX 4070',
  vram_total_gb: 12,
  vram_livre_gb: 2.5,
  classes: { llm: 'medio', imagem: 'media', movimento: '1080p' },
}
const perfil = (gpus: unknown[]) => ({
  gpus,
  cpu: { nome: 'Ryzen', nucleos: 8 },
  ram: { total_gb: 32, livre_gb: 16 },
})

const api = vi.hoisted(() => ({
  obter_recursos: vi.fn(),
  obter_tema: vi.fn(),
  definir_tema: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)

import RailApp from '../../frontend/src/componentes/rail_app.vue'
import TopoApp from '../../frontend/src/componentes/topo_app.vue'

// v-navigation-drawer e v-app-bar precisam de um v-app (layout) por fora.
function dentro_do_app(componente: Component): Component {
  return defineComponent({ render: () => h(VApp, null, { default: () => h(componente) }) })
}

const rotas = [
  { path: '/', component: { template: '<div />' } },
  { path: '/projetos', component: { template: '<div />' } },
  { path: '/sistema', component: { template: '<div />' } },
  { path: '/jobs', component: { template: '<div />' } },
  { path: '/configuracoes', component: { template: '<div />' } },
]

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('rail_app', () => {
  it('rail mostra Projetos, Sistema, Jobs e Configurações com Projetos ativo', async () => {
    api.obter_tema.mockResolvedValue('escuro')
    const wrapper = montar(dentro_do_app(RailApp), { rotas })
    await wrapper.vm.$router.push('/projetos')
    await flushPromises()

    const html = wrapper.html()
    for (const nome of ['Projetos', 'Sistema', 'Jobs', 'Configurações']) {
      expect(html).toContain(`aria-label="${nome}"`)
    }
    expect(html).toContain('/projetos')
    expect(html).toContain('/sistema')
    expect(html).toContain('/jobs')
    expect(html).toContain('/configuracoes')
    expect(wrapper.find('[data-testid="rail-projetos"]').classes()).toContain('v-list-item--active')
    expect(wrapper.find('[data-testid="rail-configuracoes"]').classes()).not.toContain('v-list-item--active')
    const botao_tema = wrapper.find('[data-testid="alternar-tema"]')
    expect(botao_tema.exists()).toBe(true)
    expect(botao_tema.attributes('aria-label')).toBeTruthy()
    wrapper.unmount()
  })
})

describe('topo_app', () => {
  it('chip de GPU mostra VRAM', async () => {
    api.obter_recursos.mockResolvedValue(perfil([GPU]))
    const wrapper = montar(dentro_do_app(TopoApp), { rotas })
    await flushPromises()

    const chip = wrapper.find('[data-testid="chip-gpu"]')
    expect(chip.text()).toContain('RTX 4070')
    expect(chip.text()).toContain('9,5/12 GB')
    wrapper.unmount()
  })

  it('sem GPU mostra GPU indisponível', async () => {
    api.obter_recursos.mockResolvedValue(perfil([]))
    const wrapper = montar(dentro_do_app(TopoApp), { rotas })
    await flushPromises()

    expect(wrapper.find('[data-testid="chip-gpu"]').text()).toContain('GPU indisponível')
    wrapper.unmount()
  })

  it('tenta carregar os recursos de novo após 3 s quando o perfil continua nulo', async () => {
    vi.useFakeTimers()
    // Primeira chamada falha em silêncio (nvidia-smi lento); a segunda traz a GPU.
    api.obter_recursos.mockRejectedValueOnce(new Error('lento')).mockResolvedValue(perfil([GPU]))
    const wrapper = montar(dentro_do_app(TopoApp), { rotas })
    await flushPromises()

    expect(api.obter_recursos).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="chip-gpu"]').text()).toContain('GPU indisponível')

    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()

    expect(api.obter_recursos).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="chip-gpu"]').text()).toContain('RTX 4070')

    // Só uma nova tentativa: nenhuma terceira chamada depois.
    await vi.advanceTimersByTimeAsync(10000)
    expect(api.obter_recursos).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('não repete a tentativa quando o perfil já veio', async () => {
    vi.useFakeTimers()
    api.obter_recursos.mockResolvedValue(perfil([GPU]))
    const wrapper = montar(dentro_do_app(TopoApp), { rotas })
    await flushPromises()
    await vi.advanceTimersByTimeAsync(5000)

    expect(api.obter_recursos).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })
})
