// executor-jobs · 4.4 · Estado por cena do projeto atual, derivado da `referencia` dos jobs da fila.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { EventSourceFalso } from '../apoio/event_source_falso'

const api = vi.hoisted(() => ({
  obter_projeto: vi.fn(),
  listar_cenas: vi.fn(),
  listar_personagens: vi.fn(),
  obter_pipeline: vi.fn(),
  obter_estado_render: vi.fn(),
  obter_estado_voz: vi.fn(),
  listar_jobs: vi.fn(),
  retomar_job: vi.fn(),
  cancelar_job: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)

import { useFilaStore } from '../../frontend/src/stores/fila'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'

let seq = 0
const job = (referencia: string, extra: Record<string, unknown> = {}) => ({
  id: `j${++seq}`,
  nome: 'x',
  gpu: null,
  prioridade: 'batch' as const,
  status: 'executando' as const,
  mensagem: null,
  sugestao: null,
  referencia,
  progresso: 0,
  etapa: null,
  criado_em: seq,
  ...extra,
})

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
  seq = 0
  EventSourceFalso.reiniciar()
  vi.stubGlobal('EventSource', EventSourceFalso)
  api.obter_projeto.mockResolvedValue({ id: 'p1' })
  api.listar_cenas.mockResolvedValue([])
  api.listar_personagens.mockResolvedValue([])
  api.obter_pipeline.mockResolvedValue({ etapas: [] })
  api.obter_estado_render.mockResolvedValue({ cenas: [] })
  api.obter_estado_voz.mockResolvedValue({ cenas: [] })
})

describe('projeto_atual · estado por cena', () => {
  it('cenas_jobs traz o último job de imagem, vídeo e voz por ordem e ignora outro projeto', async () => {
    const fila = useFilaStore()
    const antigo = job('video:p1:cena_2', { status: 'erro' })
    const novo = job('video:p1:cena_2')
    fila.jobs = [
      job('imagem:p1:cena_1'),
      antigo,
      novo,
      job('voz:p1:cena_2'),
      job('imagem:p2:cena_1'),
      job('export:p1:final'),
    ]
    const store = useProjetoAtualStore()
    await store.carregar('p1')

    const por_cena = store.cenas_jobs
    expect(Object.keys(por_cena).map(Number)).toEqual([1, 2])
    expect(por_cena[1].imagem?.referencia).toBe('imagem:p1:cena_1')
    expect(por_cena[1].video).toBeUndefined()
    expect(por_cena[2].video?.id).toBe(novo.id)
    expect(por_cena[2].voz?.referencia).toBe('voz:p1:cena_2')
  })

  it('job_export acha export:<id>:final do projeto atual', async () => {
    const fila = useFilaStore()
    const alvo = job('export:p1:final')
    fila.jobs = [job('export:p2:final'), alvo]
    const store = useProjetoAtualStore()
    await store.carregar('p1')
    expect(store.job_export?.id).toBe(alvo.id)
  })

  it('job que vira concluido dispara o recarregamento do estado de mídia', async () => {
    const fila = useFilaStore()
    fila.conectar()
    const fonte = EventSourceFalso.instancias[0]
    const store = useProjetoAtualStore()
    await store.carregar('p1')

    fonte.emitir('job_atualizado', { job: job('video:p1:cena_1') })
    expect(api.obter_estado_render).not.toHaveBeenCalled()

    fonte.emitir('job_atualizado', { job: job('video:p1:cena_1', { status: 'concluido', progresso: 100 }) })
    await vi.waitFor(() => expect(api.obter_estado_render).toHaveBeenCalledWith('p1'))
    expect(api.obter_estado_voz).toHaveBeenCalledWith('p1')
  })

  // episodios-e-documento · 7.2: um episódio do enredo que conclui traz cenas novas, e um que
  // falha muda a etapa Roteiro para erro; nos dois casos o projeto e as etapas recarregam.
  it('job de episódio do enredo que conclui ou falha recarrega cenas e etapas', async () => {
    const fila = useFilaStore()
    fila.conectar()
    const fonte = EventSourceFalso.instancias[0]
    const store = useProjetoAtualStore()
    await store.carregar('p1')
    api.listar_cenas.mockClear()
    api.obter_pipeline.mockClear()

    fonte.emitir('job_atualizado', { job: job('enredo:p1:ep_1', { status: 'concluido' }) })
    await vi.waitFor(() => expect(api.listar_cenas).toHaveBeenCalledWith('p1'))

    api.obter_pipeline.mockClear()
    fonte.emitir('job_atualizado', { job: job('enredo:p1:ep_2', { status: 'erro', mensagem: 'falhou' }) })
    await vi.waitFor(() => expect(api.obter_pipeline).toHaveBeenCalledWith('p1'))
  })

  it('conclusão de job de outro projeto não recarrega', async () => {
    const fila = useFilaStore()
    fila.conectar()
    const store = useProjetoAtualStore()
    await store.carregar('p1')
    EventSourceFalso.instancias[0].emitir('job_atualizado', {
      job: job('video:p2:cena_1', { status: 'concluido' }),
    })
    await Promise.resolve()
    expect(api.obter_estado_render).not.toHaveBeenCalled()
  })
})
