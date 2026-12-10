// Porte Zustand de testes/ui/projeto_atual.test.ts, projeto_atual_cenas.test.ts e
// projeto_atual_imagem.test.ts (store projeto_atual, função pura primeira_etapa, estado por cena).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Etapa } from '@compartilhado/contratos'
import { EventSourceFalso } from '../../apoio/event_source_falso'

const api = vi.hoisted(() => ({
  obter_projeto: vi.fn(),
  listar_cenas: vi.fn(),
  listar_personagens: vi.fn(),
  obter_pipeline: vi.fn(),
  obter_estado_render: vi.fn(),
  obter_estado_voz: vi.fn(),
  listar_episodios: vi.fn(async () => ({ plano_aprovado: false, episodios: [] })),
  listar_jobs: vi.fn(),
  retomar_job: vi.fn(),
  cancelar_job: vi.fn(),
}))
vi.mock('@/api', () => api)

import { reiniciar_fila, useFilaStore } from '@/stores/fila'
import {
  imagem_cena,
  job_export,
  cenas_jobs,
  primeira_etapa,
  reiniciar_projeto_atual,
  useProjetoAtualStore,
} from '@/stores/projeto_atual'

const projeto = () => useProjetoAtualStore.getState()

beforeEach(() => {
  reiniciar_fila()
  reiniciar_projeto_atual()
  vi.clearAllMocks()
  EventSourceFalso.reiniciar()
  vi.stubGlobal('EventSource', EventSourceFalso)
})

// ---- projeto_atual.test.ts ----
const etapa = (id: Etapa['id'], estado_: Etapa['estado']): Etapa => ({ id, estado: estado_, feitas: 0, total: 1 })
describe('projeto_atual', () => {
  it('trocar de projeto com listar_episodios falhando não deixa episódios e estados do anterior', async () => {
    api.obter_projeto.mockResolvedValue({ id: 'pA' })
    api.listar_cenas.mockResolvedValue([])
    api.listar_personagens.mockResolvedValue([])
    api.obter_pipeline.mockResolvedValue({ etapas: [] })
    useProjetoAtualStore.setState({
      id: 'pA',
      episodios: [{ numero: 1 }] as never,
      plano_aprovado: true,
      estado_render: { x: 1 } as never,
      estado_voz: { y: 1 } as never,
    })
    api.obter_projeto.mockResolvedValue({ id: 'pB' })
    api.listar_episodios.mockRejectedValueOnce(new Error('fora do ar'))
    await useProjetoAtualStore.getState().carregar('pB')
    expect(projeto().projeto).toEqual({ id: 'pB' })
    expect(projeto().episodios).toEqual([])
    expect(projeto().plano_aprovado).toBe(false)
    expect(projeto().estado_render).toBeNull()
    expect(projeto().estado_voz).toBeNull()
  })

  it('carregar expõe projeto, cenas ordenadas e etapas', async () => {
    api.obter_projeto.mockResolvedValue({ id: 'p1', titulo: 'Lenda' })
    api.listar_cenas.mockResolvedValue([{ id: 'c2', ordem: 2 }, { id: 'c1', ordem: 1 }])
    api.listar_personagens.mockResolvedValue([{ id: 'x' }])
    api.obter_pipeline.mockResolvedValue({ etapas: [etapa('roteiro', 'pronta')] })
    const store = useProjetoAtualStore.getState()
    await store.carregar('p1')

    expect(projeto().projeto?.titulo).toBe('Lenda')
    expect(projeto().cenas.map((c) => c.id)).toEqual(['c1', 'c2'])
    expect(projeto().personagens).toHaveLength(1)
    expect(projeto().etapas).toHaveLength(1)
    expect(projeto().carregando).toBe(false)
    expect(projeto().erro).toBeNull()
  })

  it('404 vira erro com a mensagem e projeto nulo', async () => {
    api.obter_projeto.mockRejectedValue(new Error('Projeto não encontrado'))
    api.listar_cenas.mockResolvedValue([])
    api.listar_personagens.mockResolvedValue([])
    api.obter_pipeline.mockRejectedValue(new Error('Projeto não encontrado'))
    const store = useProjetoAtualStore.getState()
    await store.carregar('zz')

    expect(projeto().erro).toBe('Projeto não encontrado')
    expect(projeto().projeto).toBeNull()
    expect(projeto().carregando).toBe(false)
  })

  it('recarregar_pipeline atualiza só as etapas', async () => {
    api.obter_projeto.mockResolvedValue({ id: 'p1', titulo: 'Lenda' })
    api.listar_cenas.mockResolvedValue([])
    api.listar_personagens.mockResolvedValue([])
    api.obter_pipeline.mockResolvedValueOnce({ etapas: [] }).mockResolvedValueOnce({ etapas: [etapa('voz', 'pronta')] })
    const store = useProjetoAtualStore.getState()
    await store.carregar('p1')
    await store.recarregar_pipeline()
    expect(projeto().etapas[0]?.id).toBe('voz')
    expect(api.obter_projeto).toHaveBeenCalledTimes(1)
  })
})

describe('primeira_etapa', () => {
  it('roteiro, personagens e cenas prontos levam a voz', () => {
    const etapas = [
      etapa('roteiro', 'pronta'),
      etapa('personagens', 'pronta'),
      etapa('cenas', 'pronta'),
      etapa('voz', 'pendente'),
      etapa('render', 'bloqueada'),
      etapa('montagem', 'bloqueada'),
    ]
    expect(primeira_etapa(etapas)).toBe('voz')
  })

  it('tudo pronto leva a montagem', () => {
    const ids = ['roteiro', 'personagens', 'cenas', 'voz', 'render', 'montagem'] as const
    expect(primeira_etapa(ids.map((i) => etapa(i, 'pronta')))).toBe('montagem')
  })

  it('lista vazia cai em roteiro', () => {
    expect(primeira_etapa([])).toBe('roteiro')
  })
})

// ---- projeto_atual_cenas.test.ts ----
const mocks_padrao = () => {
  api.obter_projeto.mockResolvedValue({ id: 'p1' })
  api.listar_cenas.mockResolvedValue([])
  api.listar_personagens.mockResolvedValue([])
  api.obter_pipeline.mockResolvedValue({ etapas: [] })
  api.obter_estado_render.mockResolvedValue({ cenas: [] })
  api.obter_estado_voz.mockResolvedValue({ cenas: [] })
}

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

describe('projeto_atual · estado por cena', () => {
  beforeEach(() => {
    seq = 0
    mocks_padrao()
  })

  it('cenas_jobs traz o último job de imagem, vídeo e voz por ordem e ignora outro projeto', async () => {
    const antigo = job('video:p1:cena_2', { status: 'erro' })
    const novo = job('video:p1:cena_2')
    useFilaStore.setState({ jobs: [
      job('imagem:p1:cena_1'),
      antigo,
      novo,
      job('voz:p1:cena_2'),
      job('imagem:p2:cena_1'),
      job('export:p1:final'),
    ] })
    const store = useProjetoAtualStore.getState()
    await store.carregar('p1')

    const por_cena = cenas_jobs(projeto())
    expect(Object.keys(por_cena).map(Number)).toEqual([1, 2])
    expect(por_cena[1].imagem?.referencia).toBe('imagem:p1:cena_1')
    expect(por_cena[1].video).toBeUndefined()
    expect(por_cena[2].video?.id).toBe(novo.id)
    expect(por_cena[2].voz?.referencia).toBe('voz:p1:cena_2')
  })

  it('job_export acha export:<id>:final do projeto atual', async () => {
    const fila = useFilaStore.getState()
    const alvo = job('export:p1:final')
    useFilaStore.setState({ jobs: [job('export:p2:final'), alvo] })
    const store = useProjetoAtualStore.getState()
    await store.carregar('p1')
    expect(job_export(projeto())?.id).toBe(alvo.id)
  })

  it('job que vira concluido dispara o recarregamento do estado de mídia', async () => {
    const fila = useFilaStore.getState()
    fila.conectar()
    const fonte = EventSourceFalso.instancias[0]
    const store = useProjetoAtualStore.getState()
    await store.carregar('p1')
    // O carregar já busca os estados; o que se mede aqui é só o efeito do evento do job.
    api.obter_estado_render.mockClear()
    api.obter_estado_voz.mockClear()

    fonte.emitir('job_atualizado', { job: job('video:p1:cena_1') })
    expect(api.obter_estado_render).not.toHaveBeenCalled()

    fonte.emitir('job_atualizado', { job: job('video:p1:cena_1', { status: 'concluido', progresso: 100 }) })
    await vi.waitFor(() => expect(api.obter_estado_render).toHaveBeenCalledWith('p1'))
    expect(api.obter_estado_voz).toHaveBeenCalledWith('p1')
  })

  // episodios-e-documento · 7.2: um episódio do enredo que conclui traz cenas novas, e um que
  // falha muda a etapa Roteiro para erro; nos dois casos o projeto e as etapas recarregam.
  it('job de episódio do enredo que conclui ou falha recarrega cenas e etapas', async () => {
    const fila = useFilaStore.getState()
    fila.conectar()
    const fonte = EventSourceFalso.instancias[0]
    const store = useProjetoAtualStore.getState()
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
    const fila = useFilaStore.getState()
    fila.conectar()
    const store = useProjetoAtualStore.getState()
    await store.carregar('p1')
    // O carregar já busca os estados; o que se mede aqui é só o efeito do evento do job.
    api.obter_estado_render.mockClear()
    api.obter_estado_voz.mockClear()
    EventSourceFalso.instancias[0].emitir('job_atualizado', {
      job: job('video:p2:cena_1', { status: 'concluido' }),
    })
    await Promise.resolve()
    expect(api.obter_estado_render).not.toHaveBeenCalled()
  })
})

// ---- projeto_atual_imagem.test.ts ----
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

describe('projeto_atual · imagem por cena', () => {
  beforeEach(() => {
    mocks_padrao()
    api.obter_estado_render.mockResolvedValue(estado(null))
  })

  it('imagem_cena devolve presença e versão; cena sem estado é ausente', async () => {
    const store = useProjetoAtualStore.getState()
    await store.carregar('p1')
    expect(imagem_cena(projeto())(2)).toEqual({ presente: false, atualizado_em: null })
    await store.recarregar_midia()
    expect(imagem_cena(projeto())(1)).toEqual({ presente: true, atualizado_em: 10 })
    expect(imagem_cena(projeto())(9)).toEqual({ presente: false, atualizado_em: null })
  })

  it('job de imagem concluído recarrega o estado e muda a versão da cena 2', async () => {
    useFilaStore.getState().conectar()
    const fonte = EventSourceFalso.instancias[0]
    const store = useProjetoAtualStore.getState()
    await store.carregar('p1')
    await store.recarregar_midia()
    api.obter_estado_render.mockClear()
    api.obter_estado_render.mockResolvedValue(estado(555))

    fonte.emitir('job_atualizado', { job: job_imagem('imagem:p1:cena_2', 'concluido') })
    await vi.waitFor(() => expect(api.obter_estado_render).toHaveBeenCalledWith('p1'))
    await vi.waitFor(() => expect(imagem_cena(projeto())(2).atualizado_em).toBe(555))
    expect(imagem_cena(projeto())(2).presente).toBe(true)
  })

  it('evento de outro projeto não recarrega', async () => {
    useFilaStore.getState().conectar()
    const store = useProjetoAtualStore.getState()
    await store.carregar('p1')
    // O carregar já busca os estados; o que se mede aqui é só o efeito do evento do job.
    api.obter_estado_render.mockClear()
    api.obter_estado_voz.mockClear()
    EventSourceFalso.instancias[0].emitir('job_atualizado', {
      job: job_imagem('imagem:p2:cena_2', 'concluido'),
    })
    await Promise.resolve()
    expect(api.obter_estado_render).not.toHaveBeenCalled()
  })
})
