// Tarefa 5.3 · Primeiro uso sem fetch cru: a tela usa obter_workspace/definir_workspace.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { corpo_documento, espioes, montar } from './montar'

vi.mock('../../frontend/src/api', () => ({
  obter_workspace: vi.fn(async () => ({ pronto: false, caminho: null, sugestao: 'C:\ws\GangoyVideosWorkspace' })),
  definir_workspace: vi.fn(async (caminho: string) => ({ pronto: true, caminho, sugestao: caminho })),
}))

import { definir_workspace, obter_workspace } from '../../frontend/src/api'
import PrimeiroUso from '../../frontend/src/telas/primeiro_uso.vue'

afterEach(() => {
  corpo_documento().innerHTML = ''
})

describe('primeiro_uso', () => {
  it('mostra o caminho padrão, sem lixo, e confirma com definir_workspace', async () => {
    const wrapper = montar(PrimeiroUso)
    await flushPromises()

    expect(obter_workspace).toHaveBeenCalled()
    // O v-dialog teleporta o conteúdo para o body.
    const texto = corpo_documento().textContent ?? ''
    expect(texto).toContain('Bem-vindo ao Gangoy Vídeos')
    expect(texto).not.toContain(':title=')
    expect(texto).not.toContain('data-testid=')
    const campo = corpo_documento().querySelector('[data-testid="workspace-caminho"] input')
    expect(campo?.value).toBe('C:\ws\GangoyVideosWorkspace')

    const botao = corpo_documento().querySelector('[data-testid="confirmar-workspace"]')
    botao?.click()
    await flushPromises()

    expect(definir_workspace).toHaveBeenCalledWith('C:\ws\GangoyVideosWorkspace')
    expect(espioes.erro).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
