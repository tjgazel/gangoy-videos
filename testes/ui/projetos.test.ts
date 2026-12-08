// Tarefa 2.2 (projetos-e-cast) · tela Projetos: grade de cards, busca sem acento, vazio e falha de pipeline.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

const api = vi.hoisted(() => ({
  listar_projetos: vi.fn(),
  obter_pipeline: vi.fn(),
  url_midia: vi.fn((id: string, caminho: string) => `/api/midia/${id}/${caminho}`),
}))
vi.mock('../../frontend/src/api', () => api)

import Projetos from '../../frontend/src/telas/projetos.vue'
import { montar } from './montar'

const NOVO = { path: '/projetos/novo', component: { template: '<div />' } }
const RAIZ = { path: '/', component: { template: '<div />' } }

function projeto(id: string, titulo: string) {
  return { id, titulo, descricao: `Descrição de ${titulo}`, modelo: 'llama3', num_cenas: 3, atualizado_em: 1_700_000_000_000 }
}

const pipeline_ok = {
  etapas: ['roteiro', 'personagens', 'cenas', 'voz', 'render', 'montagem'].map((id) => ({
    id, estado: 'pronta', feitas: 1, total: 1,
  })),
}

async function abrir() {
  const wrapper = montar(Projetos, { rotas: [RAIZ, NOVO] })
  await flushPromises()
  return wrapper
}

describe('projetos', () => {
  it('com 3 projetos renderiza 3 cards com barra de etapas', async () => {
    api.listar_projetos.mockResolvedValue([projeto('a', 'Ação na praia'), projeto('b', 'Lenda do rio'), projeto('c', 'Noite escura')])
    api.obter_pipeline.mockResolvedValue(pipeline_ok)
    const wrapper = await abrir()

    expect(wrapper.findAll('[data-testid="card-projeto"]')).toHaveLength(3)
    expect(wrapper.findAll('[data-testid="barra-etapas"]')).toHaveLength(3)
    expect(wrapper.find('[aria-label="Roteiro: pronta"]').exists()).toBe(true)
    expect(api.obter_pipeline).toHaveBeenCalledTimes(3)
  })

  it('a busca por "acao" deixa só "Ação na praia"', async () => {
    api.listar_projetos.mockResolvedValue([projeto('a', 'Ação na praia'), projeto('b', 'Lenda do rio'), projeto('c', 'Noite escura')])
    api.obter_pipeline.mockResolvedValue(pipeline_ok)
    const wrapper = await abrir()

    await wrapper.find('[data-testid="busca-projetos"] input').setValue('acao')

    const cards = wrapper.findAll('[data-testid="card-projeto"]')
    expect(cards).toHaveLength(1)
    expect(cards[0].text()).toContain('Ação na praia')
  })

  it('busca sem resultado avisa e não mostra o estado vazio de criação', async () => {
    api.listar_projetos.mockResolvedValue([projeto('a', 'Ação na praia')])
    api.obter_pipeline.mockResolvedValue(pipeline_ok)
    const wrapper = await abrir()

    await wrapper.find('[data-testid="busca-projetos"] input').setValue('zzz')

    expect(wrapper.findAll('[data-testid="card-projeto"]')).toHaveLength(0)
    expect(wrapper.find('[data-testid="busca-sem-resultado"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Criar primeiro projeto')
  })

  it('lista vazia mostra "Criar primeiro projeto", que leva a /projetos/novo', async () => {
    api.listar_projetos.mockResolvedValue([])
    const wrapper = await abrir()

    const botao = wrapper.find('[data-testid="btn-criar-primeiro"]')
    expect(botao.text()).toContain('Criar primeiro projeto')
    expect(botao.attributes('href')).toBe('/projetos/novo')
  })

  it('falha no pipeline de um projeto não derruba a grade', async () => {
    api.listar_projetos.mockResolvedValue([projeto('a', 'Ação na praia'), projeto('b', 'Lenda do rio')])
    api.obter_pipeline.mockImplementation(async (id: string) => {
      if (id === 'a') throw new Error('falhou')
      return pipeline_ok
    })
    const wrapper = await abrir()

    expect(wrapper.findAll('[data-testid="card-projeto"]')).toHaveLength(2)
    const barras = wrapper.findAll('[data-testid="barra-etapas"]')
    expect(barras[0].find('[aria-label="Roteiro: sem informação"]').exists()).toBe(true)
    expect(barras[1].find('[aria-label="Roteiro: pronta"]').exists()).toBe(true)
  })
})
