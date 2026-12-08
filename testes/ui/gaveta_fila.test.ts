// executor-jobs · 4.6 · gaveta da fila: grupos, cancelar o pendente, retomar o interrompido.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

const estado = vi.hoisted(() => ({
  jobs: [] as Array<Record<string, unknown>>,
  cancelar: vi.fn(async (_id: string) => {}),
  retomar: vi.fn(async (_id: string) => {}),
  push: vi.fn(),
}))

vi.mock('vue-router', async (importar_original) => ({
  ...(await importar_original<typeof import('vue-router')>()),
  useRouter: () => ({ push: estado.push }),
}))

vi.mock('../../frontend/src/stores/fila', () => ({
  useFilaStore: () => {
    const jobs = estado.jobs
    const por = (s: string) => jobs.filter((j) => j.status === s)
    return {
      jobs,
      ativos: por('executando'),
      pendentes: por('pendente'),
      interrompidos: por('interrompido'),
      com_erro: por('erro'),
      concluidos: por('concluido'),
      cancelar: estado.cancelar,
      retomar: estado.retomar,
    }
  },
}))

import GavetaFila from '../../frontend/src/componentes/gaveta_fila.vue'

const job = (extra: Record<string, unknown>) => ({
  id: 'j1',
  nome: 'render_video',
  gpu: null,
  prioridade: 'batch',
  status: 'executando',
  mensagem: null,
  sugestao: null,
  referencia: 'video:p1:cena_1',
  progresso: 35,
  etapa: null,
  cancelado_em: null,
  ...extra,
})

describe('gaveta_fila', () => {
  it('lista os grupos, cancela o pendente e retoma o interrompido', async () => {
    estado.jobs = [
      job({}),
      job({ id: 'j2', status: 'pendente', progresso: 0, referencia: 'video:p1:cena_2' }),
      job({ id: 'j3', status: 'interrompido', cancelado_em: 1, referencia: 'video:p1:cena_3' }),
    ]
    const wrapper = montar(GavetaFila)
    await flushPromises()

    const titulos = wrapper.findAll('[data-testid="painel-grupo"]').map((g) => g.attributes('data-grupo'))
    expect(titulos).toEqual(['Em execução', 'Pendentes', 'Interrompidos'])

    await wrapper.get('[aria-label="Cancelar Vídeo · cena 2"]').trigger('click')
    expect(estado.cancelar).toHaveBeenCalledWith('j2')

    await wrapper.get('[data-testid="retomar-job"]').trigger('click')
    expect(estado.retomar).toHaveBeenCalledWith('j3')
    wrapper.unmount()
  })

  it('fila vazia mostra a mensagem', async () => {
    estado.jobs = []
    const wrapper = montar(GavetaFila)
    expect(wrapper.get('[data-testid="painel-vazio"]').text()).toBe('Nenhum job na fila.')
    wrapper.unmount()
  })

  it('job em erro tem Retomar e Ver todos leva a /jobs', async () => {
    estado.retomar.mockClear()
    estado.push.mockClear()
    estado.jobs = [job({ id: 'j9', status: 'erro', mensagem: 'falhou' })]
    const wrapper = montar(GavetaFila)
    await flushPromises()

    await wrapper.get('[data-testid="retomar-job"]').trigger('click')
    expect(estado.retomar).toHaveBeenCalledWith('j9')

    await wrapper.get('[data-testid="ver-todos-jobs"]').trigger('click')
    expect(estado.push).toHaveBeenCalledWith('/jobs')
    wrapper.unmount()
  })
})
