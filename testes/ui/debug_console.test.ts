// Tarefa 6.3 · Console de debug só em DEV e com ícone válido.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { espioes, montar } from './montar'
import DebugConsole from '../../frontend/src/componentes/debug_console.vue'

// Registra um log pela mesma função global que as telas usam (addDebugLog).
async function registrar_log(mensagem: string): Promise<void> {
  // O tsconfig.node não tem a lib DOM: o window é lido pelo globalThis (como em montar.ts).
  const alvo = globalThis as unknown as { addDebugLog: (m: string, t: string) => void }
  alvo.addDebugLog(mensagem, 'info')
  await nextTick()
}

describe('debug_console', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('não renderiza nada fora de DEV, mesmo com logs', async () => {
    vi.stubEnv('DEV', false)
    const wrapper = montar(DebugConsole)
    await registrar_log('log de teste')

    expect(wrapper.html()).toBe('<!--v-if-->')
    expect(wrapper.text()).toBe('')
    expect(espioes.erro).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('renderiza em DEV com ícone SVG válido no botão de limpar', async () => {
    vi.stubEnv('DEV', true)
    const wrapper = montar(DebugConsole)
    await registrar_log('log de teste')

    expect(wrapper.text()).toContain('DEBUG CONSOLE')
    const botao = wrapper.find('button')
    expect(botao.exists()).toBe(true)
    expect(botao.html()).toContain('svg')
    expect(botao.html()).not.toContain('mdiAccount')
    expect(espioes.erro).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
