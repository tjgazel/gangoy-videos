// configuracao-provedores · 2.2 · Página Configurações (spec configuracao-provedores — "Seções e cartões";
// shell-workspace — "Workspace na página Configurações"; design D6).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import type { ProvedorListadoApi } from '../../compartilhado/contratos/provedores'

const ELEVEN: ProvedorListadoApi = {
  id: 'elevenlabs',
  nome: 'ElevenLabs',
  secao: 'voz_ia',
  testavel: true,
  campos: [
    { id: 'chave', rotulo: 'Chave da API', tipo: 'segredo', configurado: false, origem: 'nenhuma' },
    { id: 'cota', rotulo: 'Cota mensal', tipo: 'numero', configurado: false, origem: 'padrao', valor: 10000 },
  ],
}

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
  testar_conexao_eleven: vi.fn(),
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
  it('mostra as três seções com ElevenLabs em voz, YouTube em publicação e o workspace', async () => {
    api.listar_provedores.mockResolvedValue([ELEVEN, YOUTUBE])
    const wrapper = montar(Configuracoes)
    await flushPromises()

    expect(wrapper.text()).toContain('Configurações')
    const voz = wrapper.find('[data-testid="secao-voz-ia"]')
    const publicacao = wrapper.find('[data-testid="secao-publicacao"]')
    const workspace = wrapper.find('[data-testid="secao-workspace-config"]')
    expect(voz.text()).toContain('Provedores de voz e IA')
    expect(voz.text()).toContain('ElevenLabs')
    expect(voz.text()).toContain('Não configurado')
    expect(voz.text()).not.toContain('YouTube')
    expect(publicacao.text()).toContain('Plataformas de publicação')
    expect(publicacao.text()).toContain('YouTube')
    expect(publicacao.text()).toContain('Não configurado')
    expect(publicacao.text()).not.toContain('ElevenLabs')
    expect(workspace.text()).toContain('Pasta de trabalho')
    expect(workspace.find('[data-testid="secao-workspace"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('atualizado de um cartão troca o provedor na lista', async () => {
    api.listar_provedores.mockResolvedValue([ELEVEN, YOUTUBE])
    const wrapper = montar(Configuracoes)
    await flushPromises()

    const novo: ProvedorListadoApi = {
      ...ELEVEN,
      campos: [
        { id: 'chave', rotulo: 'Chave da API', tipo: 'segredo', configurado: true, origem: 'banco', final: 'abcd' },
        ELEVEN.campos[1],
      ],
    }
    wrapper.findAllComponents(CartaoProvedor)[0].vm.$emit('atualizado', novo)
    await flushPromises()

    const voz = wrapper.find('[data-testid="secao-voz-ia"]')
    expect(voz.text()).toContain('Configurado')
    expect(voz.text()).not.toContain('Não configurado')
    expect(wrapper.find('[data-testid="secao-publicacao"]').text()).toContain('Não configurado')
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
