// estudio-base · 4.5 · D9 · Caminho do canal na série: o topo mostra "Canais › <canal> › <série> › <etapa>",
// com o canal como link para /canais/<id>.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { VApp } from 'vuetify/components'
import { criar_vuetify } from '../../frontend/src/vuetify'

const api = vi.hoisted(() => ({
  obter_recursos: vi.fn(async () => ({ gpus: [], cpu: { nome: 'x', nucleos: 1 }, ram: { total_gb: 1, livre_gb: 1 } })),
  obter_tema: vi.fn(),
  listar_episodios: vi.fn(async () => ({ plano_aprovado: false, episodios: [] })),
}))
vi.mock('../../frontend/src/api', () => api)

import { roteador } from '../../frontend/src/router'
import TopoApp from '../../frontend/src/componentes/topo_app.vue'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'
import { useCanaisStore } from '../../frontend/src/stores/canais'
import type { CanalDetalhado, Projeto } from '../../frontend/src/api'

afterEach(() => vi.clearAllMocks())

// Só o topo: o projeto aberto é posto direto na store (o layout do projeto tem teste próprio).
function montar_topo() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const app = defineComponent({ render: () => h(VApp, null, { default: () => [h(TopoApp)] }) })
  const wrapper = mount(app, { global: { plugins: [criar_vuetify(), pinia, roteador] } })
  return { wrapper, pinia }
}

function migalhas(wrapper: ReturnType<typeof mount>): string {
  return wrapper.find('[data-testid="migalhas"]').text().replace(/\s+/g, ' ')
}

describe('topo_app · caminho do canal', () => {
  it('Caminho do canal na série: aba Plano mostra Canais › Gangoy Bíblia › título e o canal leva a /canais/<id>', async () => {
    const { wrapper } = montar_topo()
    useProjetoAtualStore().projeto = {
      id: 'p1',
      titulo: 'Êxodo',
      canal_id: 'c1',
      canal_nome: 'Gangoy Bíblia',
    } as unknown as Projeto
    await roteador.push('/projetos/p1/plano')
    await flushPromises()

    expect(migalhas(wrapper)).toContain('Canais›Gangoy Bíblia›Êxodo›Plano da história')

    const link_canais = wrapper.findAll('[data-testid="migalhas"] a').find((a) => a.text() === 'Canais')
    expect(link_canais?.attributes('href')).toMatch(/#?\/canais$/)

    const link_canal = wrapper.findAll('[data-testid="migalhas"] a').find((a) => a.text() === 'Gangoy Bíblia')
    expect(link_canal, 'link do canal').toBeTruthy()
    await link_canal!.trigger('click')
    await flushPromises()
    expect(roteador.currentRoute.value.path).toMatch(/^\/canais\/c1(\/|$)/)

    wrapper.unmount()
  })

  it('projeto sem canal mantém Projetos › título › etapa', async () => {
    const { wrapper } = montar_topo()
    useProjetoAtualStore().projeto = { id: 'p2', titulo: 'Antigo', canal_id: null, canal_nome: null } as unknown as Projeto
    await roteador.push('/projetos/p2/plano')
    await flushPromises()
    const texto = migalhas(wrapper)
    expect(texto).toContain('Projetos›Antigo›Plano da história')
    expect(texto).not.toContain('Canais')
    wrapper.unmount()
  })

  it('wizard nova-serie mostra Canais › <nome do canal> › Nova série', async () => {
    const { wrapper } = montar_topo()
    useCanaisStore().atual = { id: 'c1', nome: 'Gangoy Bíblia' } as unknown as CanalDetalhado
    await roteador.push('/canais/c1/series/nova')
    await flushPromises()
    expect(migalhas(wrapper)).toContain('Canais›Gangoy Bíblia›Nova série')
    wrapper.unmount()
  })
})
