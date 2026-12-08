// Tarefa 3.3 · shell montado no App.vue: rota raiz, migalhas e console de debug só em DEV.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

vi.mock('../../frontend/src/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  obter_tema: vi.fn(async () => 'escuro'),
  obter_recursos: vi.fn(async () => ({
    gpus: [],
    cpu: { nome: 'Ryzen', nucleos: 8 },
    ram: { total_gb: 32, livre_gb: 16 },
  })),
  obter_workspace: vi.fn(async () => ({ configurado: true, caminho: 'D:/ws' })),
}))

vi.mock('../../frontend/src/stores/fila', () => ({
  useFilaStore: () => ({
    jobs: [],
    ativos: [],
    pendentes: [],
    interrompidos: [],
    com_erro: [],
    concluidos: [],
    carregar: async () => {},
    conectar: () => {},
    observar: () => () => {},
    retomar: async () => {},
  }),
}))

import App from '../../frontend/src/App.vue'
import DebugConsole from '../../frontend/src/componentes/debug_console.vue'
import { roteador } from '../../frontend/src/router'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('shell no App.vue', () => {
  it('rota raiz redireciona para /projetos', async () => {
    await roteador.push('/')

    expect(roteador.currentRoute.value.path).toBe('/projetos')
  })

  it('/sistema existe com name sistema e as rotas trazem meta.migalha', async () => {
    const rotas = roteador.getRoutes()
    expect(rotas.find((r) => r.name === 'sistema')?.path).toBe('/sistema')
    expect(rotas.find((r) => r.name === 'projetos')?.meta.migalha).toBe('Projetos')
  })

  it('debug console oculto fora de DEV', async () => {
    vi.stubEnv('DEV', false)
    const wrapper = montar(App)
    await flushPromises()

    expect(wrapper.findComponent(DebugConsole).exists()).toBe(false)
    wrapper.unmount()
  })

  it('debug console presente em DEV', async () => {
    vi.stubEnv('DEV', true)
    const wrapper = montar(App)
    await flushPromises()

    expect(wrapper.findComponent(DebugConsole).exists()).toBe(true)
    wrapper.unmount()
  })
})
