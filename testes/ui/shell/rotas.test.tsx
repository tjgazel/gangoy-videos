import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, matchRoutes } from 'react-router'

// estudio-base · rotas novas + tarefa 2.2 (painel_rotas), portadas para o React Router (frontend-react 3.3).
const api = vi.hoisted(() => ({
  listar_episodios: vi.fn(),
  obter_pipeline: vi.fn(),
  obter_tema: vi.fn(async () => 'escuro'),
  definir_tema: vi.fn(async () => {}),
}))
vi.mock('@/api', () => api)

// Teste só do roteamento: telas e shell viram marcadores (as telas reais têm testes próprios).
vi.mock('@/App', async () => {
  const { Outlet } = await import('react-router')
  return { App: () => <Outlet /> }
})
vi.mock('@/telas/projeto/layout_projeto', async () => {
  const { Outlet } = await import('react-router')
  return { default: () => <div data-testid="stub-layout_projeto"><Outlet /></div> }
})
vi.mock('@/telas/inicio', () => ({ default: () => <p data-testid="stub-inicio" /> }))
vi.mock('@/telas/canais', () => ({ default: () => <p data-testid="stub-canais" /> }))
vi.mock('@/telas/novo_projeto', () => ({ default: () => <p data-testid="stub-novo_projeto" /> }))
vi.mock('@/telas/canal/layout_canal', () => ({ default: () => <p data-testid="stub-layout_canal" /> }))
vi.mock('@/telas/referencias', () => ({ default: () => <p data-testid="stub-referencias" /> }))
vi.mock('@/telas/descobrir/radar', () => ({ default: () => <p data-testid="stub-radar" /> }))
vi.mock('@/telas/formatos', () => ({ default: () => <p data-testid="stub-formatos" /> }))
vi.mock('@/telas/jobs', () => ({ default: () => <p data-testid="stub-jobs" /> }))
vi.mock('@/telas/modelos', () => ({ default: () => <p data-testid="stub-modelos" /> }))
vi.mock('@/telas/sistema', () => ({ default: () => <p data-testid="stub-sistema" /> }))
vi.mock('@/telas/configuracoes', () => ({ default: () => <p data-testid="stub-configuracoes" /> }))
vi.mock('@/telas/projeto/aba_episodios', () => ({ default: () => <p data-testid="stub-aba_episodios" /> }))
vi.mock('@/telas/projeto/etapa_personagens', () => ({ default: () => <p data-testid="stub-etapa_personagens" /> }))
const falha = vi.hoisted(() => ({ plano: false }))
vi.mock('@/telas/projeto/aba_plano', () => ({
  default: () => {
    if (falha.plano) throw new Error('quebrou ao renderizar')
    return <p data-testid="stub-aba_plano" />
  },
}))
vi.mock('@/telas/projeto/aba_videos', () => ({ default: () => <p data-testid="stub-aba_videos" /> }))
vi.mock('@/telas/projeto/aba_configuracoes', () => ({ default: () => <p data-testid="stub-aba_configuracoes" /> }))
vi.mock('@/telas/projeto/editar_episodio', () => ({ default: () => <p data-testid="stub-editar_episodio" /> }))

import { ABAS_CANAL, rotas } from '@/router'

afterEach(() => {
  vi.clearAllMocks()
  falha.plano = false
})

// Monta o roteador em memória e espera a tela (ou o redirecionamento) assentar.
async function destino(caminho: string) {
  const roteador = createMemoryRouter(rotas, { initialEntries: [caminho] })
  render(<RouterProvider router={roteador} />)
  await vi.waitFor(() => expect(roteador.state.initialized).toBe(true))
  await vi.waitFor(() => expect(roteador.state.navigation.state).toBe('idle'))
  return roteador
}

const ids = (caminho: string) => matchRoutes(rotas, caminho)?.map((m) => m.route.id) ?? []
const ultima = (caminho: string) => matchRoutes(rotas, caminho)?.at(-1)

describe('rotas do estúdio', () => {
  it.each([
    ['/', '/inicio'],
    ['/jobs', '/fila'],
    ['/referencias', '/descobrir/biblioteca'],
    ['/descobrir', '/descobrir/radar'],
    ['/projetos', '/canais'],
    ['/projetos/novo', '/canais'],
    ['/canais/x', '/canais/x/visao-geral'],
    ['/canais/x/inexistente', '/canais/x/visao-geral'],
  ])('%s redireciona para %s', async (de, para) => {
    const roteador = await destino(de)
    expect(roteador.state.location.pathname).toBe(para)
  })

  it('/jobs preserva a query ao ir para /fila', async () => {
    const roteador = await destino('/jobs?x=1')
    expect(roteador.state.location.pathname + roteador.state.location.search).toBe('/fila?x=1')
  })

  it('abas válidas do canal ficam no layout do canal', async () => {
    expect([...ABAS_CANAL]).toEqual(['visao-geral', 'series', 'identidade', 'referencias'])
    for (const aba of ABAS_CANAL) {
      const roteador = await destino(`/canais/x/${aba}`)
      expect(roteador.state.location.pathname).toBe(`/canais/x/${aba}`)
      expect(await screen.findByTestId('stub-layout_canal')).toBeInTheDocument()
      expect(ids(`/canais/x/${aba}`)).toContain(`canal-${aba}`)
      cleanup()
    }
  })

  it('/canais/x/series/nova resolve para o wizard, não para o layout do canal', async () => {
    const roteador = await destino('/canais/x/series/nova')
    expect(roteador.state.location.pathname).toBe('/canais/x/series/nova')
    expect(await screen.findByTestId('stub-novo_projeto')).toBeInTheDocument()
    expect(screen.queryByTestId('stub-layout_canal')).not.toBeInTheDocument()
    const casada = ultima('/canais/x/series/nova')
    expect(casada?.params.id).toBe('x')
    expect((casada?.route.handle as { migalha: unknown }).migalha).toEqual(['Canais', 'Nova série'])
  })

  it('telas novas e reaproveitadas com a migalha', async () => {
    const casos: [string, string, string][] = [
      ['/inicio', 'stub-inicio', 'Início'],
      ['/canais', 'stub-canais', 'Canais'],
      ['/canais/x/series', 'stub-layout_canal', 'Canais'],
      ['/fila', 'stub-jobs', 'Fila e GPU'],
      ['/descobrir/radar', 'stub-radar', 'Descobrir'],
      ['/descobrir/biblioteca', 'stub-referencias', 'Descobrir'],
      ['/formatos', 'stub-formatos', 'Formatos'],
      ['/modelos', 'stub-modelos', 'Modelos'],
    ]
    for (const [caminho, stub, migalha] of casos) {
      await destino(caminho)
      expect(await screen.findByTestId(stub), caminho).toBeInTheDocument()
      expect((ultima(caminho)?.route.handle as { migalha: string }).migalha, caminho).toBe(migalha)
      cleanup()
    }
  })

  it('/projetos/abc/plano continua resolvendo', async () => {
    const casada = ultima('/projetos/abc/plano')
    expect(casada?.route.id).toBe('aba-plano')
    expect(casada?.params.id).toBe('abc')
    await destino('/projetos/abc/plano')
    expect(await screen.findByTestId('stub-aba_plano')).toBeInTheDocument()
    expect(screen.getByTestId('stub-layout_projeto')).toBeInTheDocument()
  })
})

describe('erros e URLs desconhecidas', () => {
  it('URL desconhecida redireciona para /inicio', async () => {
    const roteador = await destino('/xyz')
    expect(roteador.state.location.pathname).toBe('/inicio')
    expect(await screen.findByTestId('stub-inicio')).toBeInTheDocument()
  })

  it('erro de render numa tela mostra o erro amigável, com o shell, e volta ao Início', async () => {
    falha.plano = true
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {})
    const roteador = await destino('/projetos/abc/plano')
    expect(await screen.findByTestId('erro-rota')).toBeInTheDocument()
    expect(screen.getByText(/quebrou ao renderizar/)).toBeInTheDocument()
    erro.mockRestore()
    falha.plano = false
    await userEvent.click(screen.getByRole('button', { name: /Início/ }))
    await vi.waitFor(() => expect(roteador.state.location.pathname).toBe('/inicio'))
    expect(await screen.findByTestId('stub-inicio')).toBeInTheDocument()
  })
})

const ep = { numero: 1, titulo: 'E1', resumo: '', cenas: 1, duracao_s: 10, estado: 'pendente' }

describe('painel_rotas', () => {
  it('rota vazia com plano aprovado vai para /episodios', async () => {
    api.listar_episodios.mockResolvedValue({ plano_aprovado: true, episodios: [ep] })
    const roteador = await destino('/projetos/p1')
    expect(roteador.state.location.pathname).toBe('/projetos/p1/episodios')
    expect(api.listar_episodios).toHaveBeenCalledWith('p1')
  })

  it('rota vazia com plano não aprovado vai para /plano', async () => {
    api.listar_episodios.mockResolvedValue({ plano_aprovado: false, episodios: [ep] })
    const roteador = await destino('/projetos/p2')
    expect(roteador.state.location.pathname).toBe('/projetos/p2/plano')
  })

  it('rota vazia sem episódios vai para /plano', async () => {
    api.listar_episodios.mockResolvedValue({ plano_aprovado: true, episodios: [] })
    const roteador = await destino('/projetos/p3')
    expect(roteador.state.location.pathname).toBe('/projetos/p3/plano')
  })

  it('falha da API na rota vazia cai em /episodios', async () => {
    api.listar_episodios.mockRejectedValue(new Error('fora do ar'))
    const roteador = await destino('/projetos/p4')
    expect(roteador.state.location.pathname).toBe('/projetos/p4/episodios')
  })

  it.each([
    ['roteiro', 'plano'],
    ['montagem', 'videos'],
    ['cenas', 'episodios'],
    ['voz', 'episodios'],
    ['render', 'episodios'],
  ])('rota antiga %s redireciona para %s', async (antiga, nova) => {
    const roteador = await destino(`/projetos/p5/${antiga}`)
    expect(roteador.state.location.pathname).toBe(`/projetos/p5/${nova}`)
  })

  it('as cinco abas e editar-episodio existem', () => {
    for (const nome of ['aba-episodios', 'aba-personagens', 'aba-plano', 'aba-videos', 'aba-configuracoes', 'editar-episodio']) {
      expect(ids('/projetos/p/' + nome.replace('aba-', '').replace('editar-episodio', 'episodios/1')), nome).toContain(nome)
    }
  })
})
