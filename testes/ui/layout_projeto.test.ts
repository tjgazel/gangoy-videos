// Tarefa 6.3 · layout do projeto: redirect para a primeira etapa pendente e breadcrumb com o título.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { RouterView } from 'vue-router'
import { VApp } from 'vuetify/components'
import { criar_vuetify } from '../../frontend/src/vuetify'

const etapas = [
  { id: 'roteiro', estado: 'pronta', feitas: 1, total: 1 },
  { id: 'personagens', estado: 'pronta', feitas: 1, total: 1 },
  { id: 'cenas', estado: 'pronta', feitas: 1, total: 1 },
  { id: 'voz', estado: 'pendente', feitas: 0, total: 1 },
  { id: 'render', estado: 'bloqueada', feitas: 0, total: 1, motivo: 'Sintetize a voz' },
  { id: 'montagem', estado: 'bloqueada', feitas: 0, total: 1, motivo: 'Renderize' },
]

const api = vi.hoisted(() => ({
  obter_pipeline: vi.fn(),
  listar_episodios: vi.fn(),
  obter_projeto: vi.fn(),
  listar_cenas: vi.fn(),
  listar_personagens: vi.fn(),
  obter_recursos: vi.fn(),
  obter_tema: vi.fn(),
  obter_estado_voz: vi.fn(),
  obter_estado_render: vi.fn(),
  listar_vozes: vi.fn(),
  // A rota do episódio monta a página do episódio, que lê o uso de vozes e os pacotes de movimento.
  uso_vozes: vi.fn(async () => []),
  listar_pacotes_movimento: vi.fn(async () => []),
  obter_montagem: vi.fn(async () => ({ cenas: [], final: { presente: false, caminho: null, tamanho_bytes: null } })),
  listar_loras: vi.fn(),
  listar_jobs: vi.fn(),
  // A página do episódio lê a prévia de cenas ao montar; sem este export o mock rejeita.
  obter_previa_episodio: vi.fn(async () => ({ cenas: [] })),
}))
vi.mock('../../frontend/src/api', () => api)

import { roteador } from '../../frontend/src/router'
import TopoApp from '../../frontend/src/componentes/topo_app.vue'

afterEach(() => vi.clearAllMocks())

function preparar() {
  api.obter_pipeline.mockResolvedValue({ etapas })
  api.listar_episodios.mockResolvedValue({ plano_aprovado: true, episodios: [] })
  api.obter_projeto.mockResolvedValue({
    id: 'p1',
    titulo: 'Lenda',
    modo_voz: 'narrado',
    max_min_episodio: 8,
    documento_nome: null,
  })
  api.listar_cenas.mockResolvedValue([])
  api.listar_personagens.mockResolvedValue([])
  api.obter_recursos.mockResolvedValue({ gpus: [], cpu: { nome: 'x', nucleos: 1 }, ram: { total_gb: 1, livre_gb: 1 } })
  api.obter_estado_voz.mockResolvedValue({ cenas: [] })
  api.obter_estado_render.mockResolvedValue({ cenas: [] })
  api.listar_vozes.mockResolvedValue([])
  api.listar_loras.mockResolvedValue([])
  api.listar_jobs.mockResolvedValue([])
}

describe('layout_projeto', () => {
  it('/projetos/:id sem episódios redireciona para o plano', async () => {
    preparar()
    api.listar_episodios.mockResolvedValue({ plano_aprovado: false, episodios: [] })
    await roteador.push('/projetos/p1')
    expect(roteador.currentRoute.value.path).toBe('/projetos/p1/plano')
  })

  it('mostra container fluid, cinco abas com testids e sem stepper', async () => {
    preparar()
    const app = defineComponent({
      render: () => h(VApp, null, { default: () => [h(RouterView)] }),
    })
    const wrapper = mount(app, { global: { plugins: [criar_vuetify(), createPinia(), roteador] } })
    await roteador.push('/projetos/p1/episodios')
    await flushPromises()

    const layout = wrapper.find('[data-testid="layout-projeto"]')
    expect(layout.classes()).toContain('v-container--fluid')
    for (const nome of ['episodios', 'personagens', 'plano', 'videos', 'configuracoes']) {
      expect(wrapper.find(`[data-testid="aba-${nome}"]`).exists(), nome).toBe(true)
    }
    expect(wrapper.find('[data-testid="aba-episodios"]').classes()).toContain('v-tab--selected')
    expect(wrapper.findComponent({ name: 'EtapaStepper' }).exists()).toBe(false)
    wrapper.unmount()
  })

  it('em episodios/:n as abas continuam e Episódios fica ativa', async () => {
    preparar()
    const app = defineComponent({
      render: () => h(VApp, null, { default: () => [h(RouterView)] }),
    })
    const wrapper = mount(app, { global: { plugins: [criar_vuetify(), createPinia(), roteador] } })
    await roteador.push('/projetos/p1/episodios/2')
    await flushPromises()
    expect(wrapper.find('[data-testid="aba-episodios"]').classes()).toContain('v-tab--selected')
    wrapper.unmount()
  })

  it('breadcrumb em /projetos/p1/personagens mostra Projetos › Lenda › Personagens', async () => {
    preparar()
    const app = defineComponent({
      render: () => h(VApp, null, { default: () => [h(TopoApp), h(RouterView)] }),
    })
    const wrapper = mount(app, { global: { plugins: [criar_vuetify(), createPinia(), roteador] } })
    await roteador.push('/projetos/p1/personagens')
    await flushPromises()

    const texto = wrapper.find('[data-testid="migalhas"]').text().replace(/\s+/g, ' ')
    expect(texto).toContain('Projetos›Lenda›Personagens')
    wrapper.unmount()
  })
})
