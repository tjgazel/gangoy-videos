// Tarefa 6.1 · store projeto_atual e função pura primeira_etapa.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Etapa } from '@compartilhado/contratos'

const api = vi.hoisted(() => ({
  obter_projeto: vi.fn(),
  listar_cenas: vi.fn(),
  listar_personagens: vi.fn(),
  obter_pipeline: vi.fn(),
  listar_episodios: vi.fn(async () => ({ plano_aprovado: false, episodios: [] })),
}))
vi.mock('../../frontend/src/api', () => api)

import { primeira_etapa, useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'

const etapa = (id: Etapa['id'], estado: Etapa['estado']): Etapa => ({ id, estado, feitas: 0, total: 1 })

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
})

describe('projeto_atual', () => {
  it('carregar expõe projeto, cenas ordenadas e etapas', async () => {
    api.obter_projeto.mockResolvedValue({ id: 'p1', titulo: 'Lenda' })
    api.listar_cenas.mockResolvedValue([{ id: 'c2', ordem: 2 }, { id: 'c1', ordem: 1 }])
    api.listar_personagens.mockResolvedValue([{ id: 'x' }])
    api.obter_pipeline.mockResolvedValue({ etapas: [etapa('roteiro', 'pronta')] })
    const store = useProjetoAtualStore()
    await store.carregar('p1')

    expect(store.projeto?.titulo).toBe('Lenda')
    expect(store.cenas.map((c) => c.id)).toEqual(['c1', 'c2'])
    expect(store.personagens).toHaveLength(1)
    expect(store.etapas).toHaveLength(1)
    expect(store.carregando).toBe(false)
    expect(store.erro).toBeNull()
  })

  it('404 vira erro com a mensagem e projeto nulo', async () => {
    api.obter_projeto.mockRejectedValue(new Error('Projeto não encontrado'))
    api.listar_cenas.mockResolvedValue([])
    api.listar_personagens.mockResolvedValue([])
    api.obter_pipeline.mockRejectedValue(new Error('Projeto não encontrado'))
    const store = useProjetoAtualStore()
    await store.carregar('zz')

    expect(store.erro).toBe('Projeto não encontrado')
    expect(store.projeto).toBeNull()
    expect(store.carregando).toBe(false)
  })

  it('recarregar_pipeline atualiza só as etapas', async () => {
    api.obter_projeto.mockResolvedValue({ id: 'p1', titulo: 'Lenda' })
    api.listar_cenas.mockResolvedValue([])
    api.listar_personagens.mockResolvedValue([])
    api.obter_pipeline.mockResolvedValueOnce({ etapas: [] }).mockResolvedValueOnce({ etapas: [etapa('voz', 'pronta')] })
    const store = useProjetoAtualStore()
    await store.carregar('p1')
    await store.recarregar_pipeline()
    expect(store.etapas[0]?.id).toBe('voz')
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
