// configuracao-provedores · 2.2 · Página Configurações (spec configuracao-provedores — "Seções e cartões";
// shell-workspace — "Workspace na página Configurações"; design D6).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import type { ProvedorListadoApi } from '../../compartilhado/contratos/provedores'

const YOUTUBE: ProvedorListadoApi = {
  id: 'youtube',
  nome: 'YouTube',
  secao: 'publicacao',
  testavel: false,
  conta: 'Conta não conectada',
  campos: [
    { id: 'client_id', rotulo: 'Client ID', tipo: 'texto', configurado: false, origem: 'nenhuma' },
    { id: 'client_secret', rotulo: 'Client Secret', tipo: 'segredo', configurado: false, origem: 'nenhuma' },
  ],
}

const api = vi.hoisted(() => ({
  listar_provedores: vi.fn(),
  salvar_provedor: vi.fn(),
  remover_campo_provedor: vi.fn(),
  obter_workspace: vi.fn(async () => ({ pronto: true, caminho: 'C:\\ws', sugestao: 'C:\\ws' })),
  mover_workspace: vi.fn(),
  abrir_workspace: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)

import Configuracoes from '../../frontend/src/telas/configuracoes.vue'
import CartaoProvedor from '../../frontend/src/componentes/configuracoes/cartao_provedor.vue'

beforeEach(() => {
  api.listar_provedores.mockReset()
})

describe('configuracoes', () => {
  // vozes-padrao · 4.3 · Cenário "Seções e cartões": só publicação e pasta de trabalho.
  it('mostra as duas seções, o YouTube "Não configurado" e nenhum cartão de voz', async () => {
    api.listar_provedores.mockResolvedValue([YOUTUBE])
    const wrapper = montar(Configuracoes)
    await flushPromises()

    expect(wrapper.text()).toContain('Configurações')
    expect(wrapper.find('[data-testid="secao-voz-ia"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Provedores de voz e IA')
    const publicacao = wrapper.find('[data-testid="secao-publicacao"]')
    const workspace = wrapper.find('[data-testid="secao-workspace-config"]')
    expect(publicacao.text()).toContain('Plataformas de publicação')
    expect(publicacao.text()).toContain('YouTube')
    expect(publicacao.text()).toContain('Não configurado')
    expect(workspace.text()).toContain('Pasta de trabalho')
    expect(workspace.find('[data-testid="secao-workspace"]').exists()).toBe(true)
    expect(wrapper.findAllComponents(CartaoProvedor)).toHaveLength(1)
    wrapper.unmount()
  })

  it('atualizado de um cartão troca o provedor na lista', async () => {
    api.listar_provedores.mockResolvedValue([YOUTUBE])
    const wrapper = montar(Configuracoes)
    await flushPromises()

    const novo: ProvedorListadoApi = {
      ...YOUTUBE,
      campos: [
        YOUTUBE.campos[0],
        { id: 'client_secret', rotulo: 'Client Secret', tipo: 'segredo', configurado: true, origem: 'banco', final: 'abcd' },
      ],
    }
    wrapper.findAllComponents(CartaoProvedor)[0].vm.$emit('atualizado', novo)
    await flushPromises()

    const publicacao = wrapper.find('[data-testid="secao-publicacao"]')
    expect(publicacao.text()).toContain('Configurado')
    expect(publicacao.text()).not.toContain('Não configurado')
    wrapper.unmount()
  })

  it('erro de carga aparece em alerta', async () => {
    api.listar_provedores.mockRejectedValue(new Error('fora do ar'))
    const wrapper = montar(Configuracoes)
    await flushPromises()

    expect(wrapper.find('[data-testid="erro-provedores"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="secao-workspace-config"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
