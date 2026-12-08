// permissoes-ferramentas · 6.3: Instalar só quando a ferramenta não está ok; Atualizar quando há versão nova.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { corpo_documento, montar } from './montar'

const api = vi.hoisted(() => ({
  obter_ferramentas: vi.fn(),
  acao_ferramenta: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => ({ ...api }))
vi.mock('../../frontend/src/stores/fila', () => ({
  useFilaStore: () => ({ ouvir: () => () => {} }),
}))

import Painel from '../../frontend/src/componentes/sistema/painel_ferramentas.vue'

function ferramenta(nome: string, extra: Record<string, unknown> = {}) {
  return { nome, rotulo: nome, estado: 'ok', mensagem: 'ok', versao: '1', torch_cuda: null, ...extra }
}

beforeEach(() => {
  vi.clearAllMocks()
})
afterEach(() => {
  corpo_documento().innerHTML = ''
})

describe('painel de ferramentas · instalar x atualizar', () => {
  it('ok sem versao_disponivel: nem Instalar nem Atualizar', async () => {
    api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta('ffmpeg')] })
    const wrapper = montar(Painel)
    await flushPromises()
    expect(wrapper.find('[data-testid="acao-instalar"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="acao-atualizar"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="acao-verificar"]').exists()).toBe(true)
  })

  it('ok com versao_disponivel: "Atualizar para X" e dispara a ação atualizar', async () => {
    api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta('ffmpeg', { versao_disponivel: '9.1' })] })
    api.acao_ferramenta.mockResolvedValue({ ferramenta: ferramenta('ffmpeg'), gravacao: { estado: 'ok', mensagem: 'ok' } })
    const wrapper = montar(Painel)
    await flushPromises()
    const botao = wrapper.get('[data-testid="acao-atualizar"]')
    expect(botao.text()).toContain('Atualizar para 9.1')
    expect(wrapper.find('[data-testid="acao-instalar"]').exists()).toBe(false)
    await botao.trigger('click')
    await flushPromises()
    expect(api.acao_ferramenta).toHaveBeenCalledWith('ffmpeg', 'atualizar')
    expect(wrapper.find('[data-testid="acao-atualizar"]').exists()).toBe(false)
  })

  it('ausente: "Instalar" e sem Atualizar', async () => {
    api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta('comfyui', { estado: 'ausente', versao: null })] })
    const wrapper = montar(Painel)
    await flushPromises()
    expect(wrapper.get('[data-testid="acao-instalar"]').text()).toContain('Instalar')
    expect(wrapper.find('[data-testid="acao-atualizar"]').exists()).toBe(false)
  })
})
