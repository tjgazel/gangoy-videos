// imagem-real-por-cena · 5.1 · Estado de imagem por cena na store do projeto (D10):
// job de imagem concluído recarrega o estado de render e a versão da prévia muda.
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

const estado = (atualizado_em: number | null) => ({
  alias: 'p1',
  cenas: [
    { ordem: 1, imagem: true, imagem_atualizada_em: 10, video: false },
    { ordem: 2, imagem: atualizado_em !== null, imagem_atualizada_em: atualizado_em, video: false },
  ],
  final: { presente: false, caminho: null, tamanho_bytes: null },
})

const job_imagem = (referencia: string, status: 'executando' | 'concluido') => ({
  id: `j-${referencia}-${status}`,
  nome: 'render_imagem',
  gpu: null,
  prioridade: 'batch' as const,
  status,
  mensagem: null,
  sugestao: null,
  referencia,
  progresso: status === 'concluido' ? 100 : 0,
  etapa: null,
  criado_em: 1,
})

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
  EventSourceFalso.reiniciar()
  vi.stubGlobal('EventSource', EventSourceFalso)
  api.obter_projeto.mockResolvedValue({ id: 'p1' })
  api.listar_cenas.mockResolvedValue([])
  api.listar_personagens.mockResolvedValue([])
  api.obter_pipeline.mockResolvedValue({ etapas: [] })
  api.obter_estado_render.mockResolvedValue(estado(null))
  api.obter_estado_voz.mockResolvedValue({ cenas: [] })
})

describe('projeto_atual · imagem por cena', () => {
  it('imagem_cena devolve presença e versão; cena sem estado é ausente', async () => {
    const store = useProjetoAtualStore()
    await store.carregar('p1')
    expect(store.imagem_cena(2)).toEqual({ presente: false, atualizado_em: null })
    await store.recarregar_midia()
    expect(store.imagem_cena(1)).toEqual({ presente: true, atualizado_em: 10 })
    expect(store.imagem_cena(9)).toEqual({ presente: false, atualizado_em: null })
  })

  it('job de imagem concluído recarrega o estado e muda a versão da cena 2', async () => {
    useFilaStore().conectar()
    const fonte = EventSourceFalso.instancias[0]
    const store = useProjetoAtualStore()
    await store.carregar('p1')
    await store.recarregar_midia()
    api.obter_estado_render.mockClear()
    api.obter_estado_render.mockResolvedValue(estado(555))

    fonte.emitir('job_atualizado', { job: job_imagem('imagem:p1:cena_2', 'concluido') })
    await vi.waitFor(() => expect(api.obter_estado_render).toHaveBeenCalledWith('p1'))
    await vi.waitFor(() => expect(store.imagem_cena(2).atualizado_em).toBe(555))
    expect(store.imagem_cena(2).presente).toBe(true)
  })

  it('evento de outro projeto não recarrega', async () => {
    useFilaStore().conectar()
    const store = useProjetoAtualStore()
    await store.carregar('p1')
    EventSourceFalso.instancias[0].emitir('job_atualizado', {
      job: job_imagem('imagem:p2:cena_2', 'concluido'),
    })
    await Promise.resolve()
    expect(api.obter_estado_render).not.toHaveBeenCalled()
  })
})
