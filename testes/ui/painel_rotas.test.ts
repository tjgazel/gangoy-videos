// Tarefa 2.2 · rotas do painel do projeto: rota vazia decide pela listagem e rotas antigas redirecionam.
import { afterEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  listar_episodios: vi.fn(),
  obter_pipeline: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)

import { roteador } from '../../frontend/src/router'

afterEach(() => vi.clearAllMocks())

const ep = { numero: 1, titulo: 'E1', resumo: '', cenas: 1, duracao_s: 10, estado: 'pendente' }

describe('painel_rotas', () => {
  it('rota vazia com plano aprovado vai para /episodios', async () => {
    api.listar_episodios.mockResolvedValue({ plano_aprovado: true, episodios: [ep] })
    await roteador.push('/projetos/p1')
    expect(roteador.currentRoute.value.path).toBe('/projetos/p1/episodios')
    expect(api.listar_episodios).toHaveBeenCalledWith('p1')
  })

  it('rota vazia com plano não aprovado vai para /plano', async () => {
    api.listar_episodios.mockResolvedValue({ plano_aprovado: false, episodios: [ep] })
    await roteador.push('/projetos/p2')
    expect(roteador.currentRoute.value.path).toBe('/projetos/p2/plano')
  })

  it('rota vazia sem episódios vai para /plano', async () => {
    api.listar_episodios.mockResolvedValue({ plano_aprovado: true, episodios: [] })
    await roteador.push('/projetos/p3')
    expect(roteador.currentRoute.value.path).toBe('/projetos/p3/plano')
  })

  it('falha da API na rota vazia cai em /episodios', async () => {
    api.listar_episodios.mockRejectedValue(new Error('fora do ar'))
    await roteador.push('/projetos/p4')
    expect(roteador.currentRoute.value.path).toBe('/projetos/p4/episodios')
  })

  it.each([
    ['roteiro', 'plano'],
    ['montagem', 'videos'],
    ['cenas', 'episodios'],
    ['voz', 'episodios'],
    ['render', 'episodios'],
  ])('rota antiga %s redireciona para %s', async (antiga, nova) => {
    await roteador.push(`/projetos/p5/${antiga}`)
    expect(roteador.currentRoute.value.path).toBe(`/projetos/p5/${nova}`)
  })

  it('as cinco abas e editar-episodio existem', () => {
    for (const nome of ['aba-episodios', 'aba-personagens', 'aba-plano', 'aba-videos', 'aba-configuracoes', 'editar-episodio']) {
      expect(roteador.hasRoute(nome), nome).toBe(true)
    }
  })
})
