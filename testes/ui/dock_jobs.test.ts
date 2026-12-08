// Tarefa 3.2 · dock de jobs no rodapé (shell-workspace: Dock de jobs no rodapé).
import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { VApp } from 'vuetify/components'
import { corpo_documento, espioes, montar, sem_lixo } from './montar'

const estado = vi.hoisted(() => ({
  jobs: [] as Array<Record<string, unknown>>,
  estado_conexao: 'aberta' as string,
  push: vi.fn(),
  ao_mudar: null as null | ((job: Record<string, unknown>, anterior: string | null) => void),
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
      carregar: async () => {},
      conectar: () => {},
      observar: (cb: typeof estado.ao_mudar) => {
        estado.ao_mudar = cb
        return () => {}
      },
      retomar: async () => {},
      cancelar: async () => {},
      estado_conexao: estado.estado_conexao,
    }
  },
}))

import DockJobs from '../../frontend/src/componentes/dock_jobs.vue'

// v-footer app precisa de um v-app (layout) por fora.
const Casca = defineComponent({ render: () => h(VApp, null, { default: () => h(DockJobs) }) })

const job = (extra: Record<string, unknown>) => ({
  id: 'j1',
  nome: 'sintetizar_voz',
  gpu: null,
  prioridade: 'batch',
  status: 'executando',
  mensagem: null,
  sugestao: null,
  referencia: null,
  ...extra,
})

describe('dock_jobs', () => {
  it('dock mostra job ativo com rótulo amigável', async () => {
    estado.jobs = [job({})]
    const wrapper = montar(Casca)
    await flushPromises()

    expect(wrapper.find('[data-testid="barra-job-ativo"]').text()).toContain('Sintetizando voz')
    expect(wrapper.find('[data-testid="chip-status"]').text()).toContain('Executando')
    expect(wrapper.find('[data-testid="abrir-painel"]').attributes('aria-label')).toBeTruthy()
    expect(espioes.erro).not.toHaveBeenCalled()
    expect(sem_lixo(wrapper)).toEqual([])
    wrapper.unmount()
  })

  it('job executando 35% mostra progresso_job e o indicador de conexão', async () => {
    estado.jobs = [job({ nome: 'render_video', referencia: 'video:p1:cena_2', progresso: 35, etapa: 'Gerando quadros' })]
    estado.estado_conexao = 'caiu'
    const wrapper = montar(Casca)
    await flushPromises()

    expect(wrapper.find('[data-testid="progresso-job"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="progresso-percentual"]').text()).toBe('35%')
    expect(wrapper.find('[data-testid="barra-conexao"]').text()).toBe('Desconectado')
    estado.estado_conexao = 'aberta'
    wrapper.unmount()
  })

  it('fila vazia mostra o resumo Nenhum job na fila', async () => {
    estado.jobs = []
    const wrapper = montar(Casca)
    await flushPromises()

    expect(wrapper.find('[data-testid="barra-resumo"]').text()).toBe('Nenhum job na fila')
    wrapper.unmount()
  })

  it('abrir-painel abre o painel da fila com os jobs agrupados', async () => {
    estado.jobs = [job({ id: 'j2', nome: 'gerar_enredo', status: 'interrompido' })]
    const wrapper = montar(Casca)
    await flushPromises()

    await wrapper.find('[data-testid="abrir-painel"]').trigger('click')
    await flushPromises()

    const corpo = corpo_documento()
    expect(corpo.querySelector('[data-testid="painel-fila"]')).not.toBeNull()
    expect(corpo.querySelector('[data-testid="retomar-job"]')).not.toBeNull()
    wrapper.unmount()
  })

  it('altura fixa do rodapé comporta o job ativo numa linha compacta', async () => {
    estado.jobs = [job({ nome: 'render_video', referencia: 'video:p1:cena_2', progresso: 35, etapa: 'Gerando quadros', gpu: 'cuda' })]
    const wrapper = montar(Casca)
    await flushPromises()

    expect(wrapper.get('[data-testid="barra-global"]').attributes('style')).toContain('height: 40px')
    const ativo = wrapper.get('[data-testid="barra-job-ativo"]')
    expect(ativo.classes()).toContain('d-flex')
    expect(ativo.get('[data-testid="progresso-job"]').classes()).toContain('progresso-job--compacto')
    expect(ativo.find('[data-testid="progresso-etapa"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('botão da fila conta só pendentes e ativos', async () => {
    estado.jobs = [
      job({ id: 'a' }),
      job({ id: 'p1', status: 'pendente' }),
      job({ id: 'p2', status: 'pendente' }),
      ...[1, 2, 3, 4, 5].map((n) => job({ id: `c${n}`, status: 'concluido' })),
      job({ id: 'e', status: 'erro' }),
      job({ id: 'i', status: 'interrompido' }),
    ]
    const wrapper = montar(Casca)
    await flushPromises()

    expect(wrapper.get('[data-testid="abrir-painel"]').text()).toContain('Fila (3)')
    wrapper.unmount()
  })

  it('alerta de erros aparece com a contagem e some sem erros', async () => {
    estado.jobs = [job({ id: 'e1', status: 'erro' }), job({ id: 'e2', status: 'erro' })]
    let wrapper = montar(Casca)
    await flushPromises()
    expect(wrapper.get('[data-testid="alerta-erros"]').text()).toContain('2 com erro')
    wrapper.unmount()

    estado.jobs = [job({ id: 'e1', status: 'erro' }), job({ id: 'e2', status: 'pendente' })]
    wrapper = montar(Casca)
    await flushPromises()
    expect(wrapper.get('[data-testid="alerta-erros"]').text()).toContain('1 com erro')
    wrapper.unmount()

    estado.jobs = [job({ id: 'e1', status: 'pendente' })]
    wrapper = montar(Casca)
    await flushPromises()
    expect(wrapper.find('[data-testid="alerta-erros"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('clicar no alerta navega para /jobs?status=erro e o toast tem Ver jobs', async () => {
    estado.push.mockClear()
    estado.jobs = [job({ id: 'e1', status: 'erro' })]
    const wrapper = montar(Casca)
    await flushPromises()

    await wrapper.get('[data-testid="alerta-erros"]').trigger('click')
    expect(estado.push).toHaveBeenCalledWith({ path: '/jobs', query: { status: 'erro' } })

    estado.ao_mudar?.(job({ id: 'e1', status: 'erro', mensagem: 'falhou' }), 'executando')
    await flushPromises()
    await wrapper.get('[data-testid="toast-ver-jobs"]').trigger('click')
    expect(estado.push).toHaveBeenCalledWith('/jobs')
    expect(wrapper.find('[data-testid="toast-ver-fila"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
