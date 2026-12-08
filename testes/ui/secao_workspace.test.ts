// migrar-workspace · 5.1 · Seção Workspace: botões, erro da API e fluxo de sucesso com reinício.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

const api = vi.hoisted(() => ({
  obter_workspace: vi.fn(),
  mover_workspace: vi.fn(),
  abrir_workspace: vi.fn(),
  obter_status: vi.fn(),
}))

vi.mock('../../frontend/src/api', () => ({ ...api }))

import SecaoWorkspace from '../../frontend/src/componentes/sistema/secao_workspace.vue'

function erro_api(msg: string, sugestao: string): Error {
  return Object.assign(new Error(msg), { name: 'ErroApi', sugestao })
}

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
  api.obter_workspace.mockResolvedValue({ pronto: true, caminho: 'C:\\ws', sugestao: 'C:\\ws' })
  vi.stubGlobal('confirm', vi.fn(() => true))
})

async function digitar_e_confirmar(wrapper: ReturnType<typeof montar>, testid: string, caminho: string) {
  await wrapper.get(`[data-testid="${testid}"]`).trigger('click')
  await wrapper.get('[data-testid="entrada-caminho-workspace"] input').setValue(caminho)
  await wrapper.get('[data-testid="btn-confirmar-caminho"]').trigger('click')
  await flushPromises()
}

describe('secao_workspace', () => {
  it('Botões e erro: mover rejeitado mostra erro e sugestão e mantém o caminho atual', async () => {
    api.mover_workspace.mockRejectedValue(erro_api('Pasta de destino já existe.', 'Escolha uma pasta vazia.'))
    const wrapper = montar(SecaoWorkspace)
    await flushPromises()
    expect(wrapper.find('[data-testid="btn-mover-workspace"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="btn-abrir-workspace"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="caminho-workspace"]').text()).toBe('C:\\ws')

    await digitar_e_confirmar(wrapper, 'btn-mover-workspace', 'D:\\novo')

    expect(api.mover_workspace).toHaveBeenCalledWith('D:\\novo')
    const erro = wrapper.get('[data-testid="erro-workspace"]').text()
    expect(erro).toContain('Pasta de destino já existe.')
    expect(erro).toContain('Escolha uma pasta vazia.')
    expect(wrapper.get('[data-testid="caminho-workspace"]').text()).toBe('C:\\ws')
  })

  it('sucesso com reiniciando espera a API voltar e recarrega', async () => {
    api.abrir_workspace.mockResolvedValue({ reiniciando: true, caminho: 'D:\\outro' })
    api.obter_status
      .mockRejectedValueOnce(new Error('fora'))
      .mockResolvedValue({ nome: 'gangoy', versao: '0' })
    const recarregar = vi.fn()
    const wrapper = montar(SecaoWorkspace, {
      props: { espera: { intervalo_ms: 1, dormir: async () => {}, recarregar } },
    })
    await flushPromises()

    await digitar_e_confirmar(wrapper, 'btn-abrir-workspace', 'D:\\outro')

    expect(api.abrir_workspace).toHaveBeenCalledWith('D:\\outro')
    expect(api.obter_status).toHaveBeenCalledTimes(2)
    expect(recarregar).toHaveBeenCalledTimes(1)
  })

  it('esgotado o tempo mostra que a API não voltou', async () => {
    api.abrir_workspace.mockResolvedValue({ reiniciando: true })
    api.obter_status.mockRejectedValue(new Error('fora'))
    const recarregar = vi.fn()
    const wrapper = montar(SecaoWorkspace, {
      props: { espera: { intervalo_ms: 1, limite_ms: 3, dormir: async () => {}, recarregar } },
    })
    await flushPromises()
    await digitar_e_confirmar(wrapper, 'btn-abrir-workspace', 'D:\\outro')
    expect(recarregar).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="aviso-reinicio"]').text()).toContain('A API não voltou; reinicie o app')
  })
})
