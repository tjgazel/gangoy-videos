// estudio-base · 3.4 · barra lateral nova (spec shell-workspace — "Rail de navegação"):
// destinos com o item ativo pelo primeiro segmento da rota, rodapé com Configurações e tema,
// alternar tema põe/tira `claro` no <html> e a preferência aberta/recolhida fica no localStorage.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { montar } from './montar'

const api = vi.hoisted(() => ({
  obter_tema: vi.fn(async () => 'escuro'),
  definir_tema: vi.fn(async () => {}),
}))
vi.mock('../../frontend/src/api', () => api)

import BarraLateral from '../../frontend/src/componentes/barra_lateral.vue'
import { useTemaStore } from '../../frontend/src/stores/tema'

const vazio = { template: '<div />' }
const rotas = [
  '/',
  '/inicio',
  '/canais',
  '/descobrir',
  '/fila',
  '/modelos',
  '/sistema',
  '/configuracoes',
  '/projetos/:id/plano',
].map((path) => ({ path, component: vazio }))

// O tsconfig.node não tem a lib DOM: acesso mínimo ao <html> e ao localStorage.
const g = globalThis as unknown as {
  document: { documentElement: { classList: { contains(c: string): boolean; remove(c: string): void } } }
  localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void; clear(): void }
}
const CHAVE = 'gangoy.barra_lateral.aberta'

async function montar_em(caminho: string): Promise<VueWrapper> {
  const wrapper = montar(BarraLateral, { rotas })
  await wrapper.vm.$router.push(caminho)
  await flushPromises()
  return wrapper
}

const ativo = (wrapper: VueWrapper, id: string) =>
  wrapper.find(`[data-testid="barra-${id}"]`).attributes('aria-current')

beforeEach(() => {
  g.localStorage.clear()
  g.document.documentElement.classList.remove('claro')
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('barra_lateral', () => {
  it('Destinos do rail: em /canais mostra os 6 destinos com Canais ativo e o rodapé', async () => {
    const wrapper = await montar_em('/canais')

    const destinos: [string, string, string][] = [
      ['inicio', 'Início', '/inicio'],
      ['canais', 'Canais', '/canais'],
      ['descobrir', 'Descobrir', '/descobrir'],
      ['fila', 'Fila e GPU', '/fila'],
      ['modelos', 'Modelos', '/modelos'],
      ['sistema', 'Sistema', '/sistema'],
    ]
    for (const [id, rotulo, caminho] of destinos) {
      const item = wrapper.find(`[data-testid="barra-${id}"]`)
      expect(item.exists()).toBe(true)
      expect(item.text()).toContain(rotulo)
      expect(item.attributes('href')).toBe(caminho)
    }
    expect(ativo(wrapper, 'canais')).toBe('page')
    expect(wrapper.find('[data-testid="barra-canais"]').attributes('data-active')).toBe('true')
    for (const id of ['inicio', 'descobrir', 'fila', 'modelos', 'sistema', 'configuracoes']) {
      expect(ativo(wrapper, id)).toBeUndefined()
    }

    const rodape = wrapper.find('[data-sidebar="footer"]')
    expect(rodape.find('[data-testid="barra-configuracoes"]').attributes('href')).toBe('/configuracoes')
    const tema = rodape.find('[data-testid="alternar-tema"]')
    expect(tema.exists()).toBe(true)
    expect(tema.attributes('aria-label')).toBeTruthy()

    expect(wrapper.text()).toContain('Gangoy Vídeos')
    expect(wrapper.find('.estudio').exists()).toBe(true)
    wrapper.unmount()
  })

  it('Série marca Canais: em /projetos/abc/plano o item Canais fica ativo', async () => {
    const wrapper = await montar_em('/projetos/abc/plano')

    expect(ativo(wrapper, 'canais')).toBe('page')
    expect(ativo(wrapper, 'inicio')).toBeUndefined()
    wrapper.unmount()
  })

  it('mapa de rotas: fila marca Fila e GPU e configuracoes marca Configurações', async () => {
    const wrapper = await montar_em('/fila')
    expect(ativo(wrapper, 'fila')).toBe('page')

    await wrapper.vm.$router.push('/configuracoes')
    await flushPromises()
    expect(ativo(wrapper, 'configuracoes')).toBe('page')
    expect(ativo(wrapper, 'fila')).toBeUndefined()
    wrapper.unmount()
  })

  it('alternar o tema chama a store e põe/tira a classe claro no <html>', async () => {
    const wrapper = await montar_em('/inicio')
    const store = useTemaStore()
    const html = g.document.documentElement

    await wrapper.find('[data-testid="alternar-tema"]').trigger('click')
    await flushPromises()
    expect(api.definir_tema).toHaveBeenCalledWith('claro')
    expect(store.atual).toBe('claro')
    expect(html.classList.contains('claro')).toBe(true)

    await wrapper.find('[data-testid="alternar-tema"]').trigger('click')
    await flushPromises()
    expect(api.definir_tema).toHaveBeenLastCalledWith('escuro')
    expect(html.classList.contains('claro')).toBe(false)
    wrapper.unmount()
  })

  it('recolher e abrir salva a preferência no localStorage e a restaura ao montar', async () => {
    const wrapper = await montar_em('/inicio')
    const sidebar = () => wrapper.find('[data-slot="sidebar"]')
    expect(sidebar().attributes('data-state')).toBe('expanded')

    await wrapper.find('[data-testid="recolher-barra"]').trigger('click')
    expect(g.localStorage.getItem(CHAVE)).toBe('false')
    expect(sidebar().attributes('data-state')).toBe('collapsed')
    wrapper.unmount()

    const outra = await montar_em('/inicio')
    expect(outra.find('[data-slot="sidebar"]').attributes('data-state')).toBe('collapsed')
    await outra.find('[data-testid="recolher-barra"]').trigger('click')
    expect(g.localStorage.getItem(CHAVE)).toBe('true')
    outra.unmount()
  })
})
