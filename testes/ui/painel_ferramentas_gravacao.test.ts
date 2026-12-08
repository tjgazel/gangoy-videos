// permissao-na-origem · 2.1 · alerta único de gravação em Sistema e aviso no primeiro uso.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { corpo_documento, montar } from './montar'

const api = vi.hoisted(() => ({
  obter_ferramentas: vi.fn(),
  acao_ferramenta: vi.fn(),
  obter_workspace: vi.fn(),
  definir_workspace: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => ({ ...api }))
vi.mock('../../frontend/src/stores/fila', () => ({
  useFilaStore: () => ({ ouvir: () => () => {} }),
}))

import Painel from '../../frontend/src/componentes/sistema/painel_ferramentas.vue'
import PrimeiroUso from '../../frontend/src/telas/primeiro_uso.vue'

function ferramenta(nome: string) {
  return { nome, rotulo: nome, estado: 'ok', mensagem: 'ok', versao: '1', torch_cuda: null }
}

const SUGESTAO =
  'Em um PowerShell como administrador, rode: `icacls "D:/app" /setintegritylevel "(OI)(CI)M"`'

beforeEach(() => {
  vi.clearAllMocks()
})
afterEach(() => {
  corpo_documento().innerHTML = ''
})

describe('painel de ferramentas · gravação no workspace', () => {
  it('falhou_mostra_um_alerta', async () => {
    api.obter_ferramentas.mockResolvedValue({
      ferramentas: [ferramenta('ffmpeg'), ferramenta('python')],
      gravacao: { estado: 'falhou', mensagem: 'Sem permissão de gravação.', sugestao: SUGESTAO },
    })
    const wrapper = montar(Painel)
    await flushPromises()
    const alertas = wrapper.findAll('[data-testid="alerta-gravacao"]')
    expect(alertas).toHaveLength(1)
    expect(alertas[0].text()).toContain('Sem permissão de gravação.')
    expect(alertas[0].text()).toContain('administrador')
    expect(alertas[0].get('.mono').text()).toBe('icacls "D:/app" /setintegritylevel "(OI)(CI)M"')
    expect(wrapper.find('[data-testid="acao-ajustar-permissoes"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="gravacao-ferramenta"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Ajustar permissões')
    expect(wrapper.text()).not.toContain('Gravação no workspace')
  })

  it.each(['ok', 'nao_aplicavel'])('ok_sem_alerta (%s)', async (estado) => {
    api.obter_ferramentas.mockResolvedValue({
      ferramentas: [ferramenta('ffmpeg')],
      gravacao: { estado, mensagem: 'Gravação liberada.' },
    })
    const wrapper = montar(Painel)
    await flushPromises()
    expect(wrapper.find('[data-testid="alerta-gravacao"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="gravacao-ferramenta"]').exists()).toBe(false)
  })

  it('verificar atualiza o alerta com a gravacao devolvida', async () => {
    api.obter_ferramentas.mockResolvedValue({
      ferramentas: [ferramenta('ffmpeg')],
      gravacao: { estado: 'ok', mensagem: 'ok' },
    })
    api.acao_ferramenta.mockResolvedValue({
      ferramenta: ferramenta('ffmpeg'),
      gravacao: { estado: 'falhou', mensagem: 'Sem permissão.', sugestao: SUGESTAO },
    })
    const wrapper = montar(Painel)
    await flushPromises()
    expect(wrapper.find('[data-testid="alerta-gravacao"]').exists()).toBe(false)
    await wrapper.get('[data-testid="acao-verificar"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="alerta-gravacao"]').text()).toContain('Sem permissão.')
  })
})

describe('primeiro uso · permissões', () => {
  it('mostra aviso se a gravacao for falhou', async () => {
    api.obter_workspace.mockResolvedValue({ pronto: false, caminho: null, sugestao: 'C:/ws/GangoyVideosWorkspace' })
    api.definir_workspace.mockResolvedValue({
      pronto: true,
      caminho: 'C:/ws',
      sugestao: 'C:/ws',
      gravacao: { estado: 'falhou', mensagem: 'Sem gravação no workspace.', sugestao: SUGESTAO },
    })
    const wrapper = montar(PrimeiroUso)
    await flushPromises()
    ;(corpo_documento().querySelector('[data-testid="confirmar-workspace"]') as { click(): void } | null)?.click()
    await flushPromises()
    const aviso = corpo_documento().querySelector('[data-testid="aviso-permissoes"]')
    expect(aviso?.textContent).toContain('Sem gravação no workspace.')
    expect(aviso?.textContent).toContain('icacls')
    wrapper.unmount()
  })
})
