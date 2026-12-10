import { readFileSync } from 'node:fs'
import path from 'node:path'
// Porte de app_shell, shell, topo_app_canal, dock_jobs, gaveta_fila e debug_console (testes/ui) para React (frontend-react 3.4).
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const GPU = {
  nome: 'RTX 4070',
  vram_total_gb: 12,
  vram_livre_gb: 2.5,
  classes: { llm: 'medio', imagem: 'media', movimento: '1080p' },
}
const perfil = (gpus: unknown[]) => ({ gpus, cpu: { nome: 'Ryzen', nucleos: 8 }, ram: { total_gb: 32, livre_gb: 16 } })

const api = vi.hoisted(() => ({
  obter_recursos: vi.fn(),
  obter_tema: vi.fn(async () => 'escuro'),
  definir_tema: vi.fn(async () => {}),
  obter_workspace: vi.fn(async () => ({ configurado: true, caminho: 'D:/ws' })),
  listar_episodios: vi.fn(async () => ({ plano_aprovado: false, episodios: [] })),
}))
vi.mock('@/api', async (importar_original) => ({ ...(await importar_original<Record<string, unknown>>()), ...api }))

import { App } from '@/App'
import { DebugConsole } from '@/componentes/debug_console'
import { DockJobs } from '@/componentes/dock_jobs'
import { SUGESTAO_SEM_MODELO_IA } from '@compartilhado/contratos/modelo_ia'
import { GavetaFila } from '@/componentes/gaveta_fila'
import { TopoApp } from '@/componentes/topo_app'
import { estado_inicial_canais, useCanaisStore } from '@/stores/canais'
import { estado_inicial_fila, useFilaStore, type JobFila } from '@/stores/fila'
import { estado_inicial_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'
import { estado_inicial_recursos, useRecursosStore } from '@/stores/recursos'
import { estado_inicial_tema, useTemaStore } from '@/stores/tema'

const job = (extra: Partial<JobFila> = {}): JobFila => ({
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

let erro: ReturnType<typeof vi.spyOn>
let observador: ((j: JobFila, anterior: string | null) => void) | null = null

function pôr_fila(jobs: JobFila[], extra: Record<string, unknown> = {}) {
  useFilaStore.setState({
    jobs,
    carregar: async () => {},
    conectar: () => {},
    observar: (fn) => {
      observador = fn
      return () => {}
    },
    ...extra,
  })
}

// Mesma checagem do `sem_lixo` do original: nada de title=/data-testid= como texto visível.
function sem_lixo(): string[] {
  const texto = document.body.textContent ?? ''
  return [/title=/, /data-testid=/].filter((r) => r.test(texto)).map(String)
}

function montar(elemento: React.ReactNode, inicial = '/', rotas_extra: RouteObject[] = []) {
  const roteador = createMemoryRouter(
    [
      { path: '/', element: elemento },
      // Como no router real: o pai marca `projeto` e a rota filha traz a etapa.
      {
        path: '/projetos/:id',
        handle: { migalha: 'Projetos', projeto: true },
        children: [{ path: 'plano', element: elemento, handle: { migalha: 'Plano da história' } }],
      }, ...rotas_extra,
    ],
    { initialEntries: [inicial] },
  )
  return { roteador, ...render(<RouterProvider router={roteador} />) }
}

beforeEach(() => {
  erro = vi.spyOn(console, 'error').mockImplementation(() => {})
  observador = null
  useFilaStore.setState(estado_inicial_fila)
  useRecursosStore.setState(estado_inicial_recursos)
  useCanaisStore.setState(estado_inicial_canais)
  useProjetoAtualStore.setState(estado_inicial_projeto_atual)
  useTemaStore.setState(estado_inicial_tema)
  api.obter_recursos.mockResolvedValue(perfil([]))
  pôr_fila([])
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
  erro.mockRestore()
})

describe('topo_app', () => {
  it('chip de GPU mostra VRAM', async () => {
    api.obter_recursos.mockResolvedValue(perfil([GPU]))
    montar(<TopoApp />)
    await waitFor(() => expect(screen.getByTestId('chip-gpu')).toHaveTextContent('9,5/12 GB'))
    expect(screen.getByTestId('chip-gpu')).toHaveTextContent('RTX 4070')
  })

  it('sem GPU mostra GPU indisponível', async () => {
    montar(<TopoApp />)
    await waitFor(() => expect(api.obter_recursos).toHaveBeenCalled())
    expect(screen.getByTestId('chip-gpu')).toHaveTextContent('GPU indisponível')
  })

  it('tenta carregar os recursos de novo após 3 s quando o perfil continua nulo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false })
    api.obter_recursos.mockRejectedValueOnce(new Error('lento')).mockResolvedValue(perfil([GPU]))
    montar(<TopoApp />)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(api.obter_recursos).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('chip-gpu')).toHaveTextContent('GPU indisponível')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(api.obter_recursos).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('chip-gpu')).toHaveTextContent('RTX 4070')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000)
    })
    expect(api.obter_recursos).toHaveBeenCalledTimes(2)
  })

  it('não repete a tentativa quando o perfil já veio', async () => {
    vi.useFakeTimers()
    api.obter_recursos.mockResolvedValue(perfil([GPU]))
    montar(<TopoApp />)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(api.obter_recursos).toHaveBeenCalledTimes(1)
  })

  it('caminho do canal na série: Canais › Gangoy Bíblia › título › etapa, com links', async () => {
    useProjetoAtualStore.setState({
      projeto: { id: 'p1', titulo: 'Êxodo', canal_id: 'c1', canal_nome: 'Gangoy Bíblia' } as never,
    })
    const { roteador } = montar(<TopoApp />, '/projetos/p1/plano', [{ path: '/canais/:id', element: <TopoApp /> }])
    const migalhas = screen.getByTestId('migalhas')
    expect(migalhas.textContent?.replace(/\s+/g, '')).toContain('Canais›GangoyBíblia›Êxodo›Planodahistória')
    expect(within(migalhas).getByRole('link', { name: 'Canais' })).toHaveAttribute('href', '/canais')
    await userEvent.click(within(migalhas).getByRole('link', { name: 'Gangoy Bíblia' }))
    expect(roteador.state.location.pathname).toMatch(/^\/canais\/c1(\/|$)/)
  })

  it('projeto sem canal mantém Projetos › título › etapa', () => {
    useProjetoAtualStore.setState({ projeto: { id: 'p2', titulo: 'Antigo', canal_id: null, canal_nome: null } as never })
    montar(<TopoApp />, '/projetos/p2/plano')
    const texto = screen.getByTestId('migalhas').textContent?.replace(/\s+/g, '') ?? ''
    expect(texto).toContain('Projetos›Antigo›Planodahistória')
    expect(texto).not.toContain('Canais')
  })

  it('wizard nova-serie mostra Canais › <nome do canal> › Nova série', () => {
    useCanaisStore.setState({ atual: { id: 'c1', nome: 'Gangoy Bíblia' } as never })
    montar(<div />, '/canais/c1/series/nova', [
      { path: '/canais/:id/series/nova', id: 'nova-serie', element: <TopoApp />, handle: { migalha: ['Canais', 'Nova série'] } },
    ])
    expect(screen.getByTestId('migalhas').textContent?.replace(/\s+/g, '')).toContain('Canais›GangoyBíblia›Novasérie')
  })
})

describe('dock_jobs', () => {
  it('dock mostra job ativo com rótulo amigável', async () => {
    pôr_fila([job()])
    montar(<DockJobs />)
    expect(screen.getByTestId('barra-job-ativo')).toHaveTextContent('Sintetizando voz')
    expect(screen.getByTestId('chip-status')).toHaveTextContent('Executando')
    expect(screen.getByTestId('abrir-painel')).toHaveAttribute('aria-label')
    expect(erro).not.toHaveBeenCalled()
    expect(sem_lixo()).toEqual([])
  })

  it('job executando 35% mostra progresso_job e o indicador de conexão', () => {
    pôr_fila([job({ nome: 'render_video', referencia: 'video:p1:cena_2', progresso: 35, etapa: 'Gerando quadros' })], {
      estado_conexao: 'caiu',
    })
    montar(<DockJobs />)
    expect(screen.getByTestId('progresso-job')).toBeInTheDocument()
    expect(screen.getByTestId('progresso-percentual')).toHaveTextContent('35%')
    expect(screen.getByTestId('barra-conexao')).toHaveTextContent('Desconectado')
  })

  it('fila vazia mostra o resumo Nenhum job na fila', () => {
    montar(<DockJobs />)
    expect(screen.getByTestId('barra-resumo')).toHaveTextContent('Nenhum job na fila')
  })

  it('abrir-painel abre o painel da fila com os jobs agrupados', async () => {
    pôr_fila([job({ id: 'j2', nome: 'gerar_enredo', status: 'interrompido' })])
    montar(<DockJobs />)
    await userEvent.click(screen.getByTestId('abrir-painel'))
    expect(await screen.findByTestId('painel-fila')).toBeInTheDocument()
    expect(screen.getByTestId('retomar-job')).toBeInTheDocument()
  })

  it('dock é renderizado dentro do cabeçalho (topo) e o cabeçalho é sticky', () => {
    pôr_fila([job()])
    montar(<TopoApp />)
    const topo = screen.getByTestId('topo')
    expect(within(topo).getByTestId('barra-global')).toBeInTheDocument()
    expect(within(topo).getByTestId('abrir-painel')).toBeInTheDocument()
    expect(topo.className).toContain('sticky')
    expect(topo.className).toContain('top-0')
    expect(topo.tagName).toBe('HEADER')
    // Migalhas numa linha só, cortadas com reticências, sem empurrar a barra e a GPU para fora.
    expect(within(topo).getByTestId('migalhas').querySelector('ol')!.className).toContain('flex-nowrap')
  })

  it('a área principal tem min-w-0: conteúdo largo rola dentro dela, sem alargar a janela', () => {
    const app = readFileSync(path.join(__dirname, '..', '..', '..', 'frontend', 'src', 'App.tsx'), 'utf-8')
    expect(app).toContain('<SidebarInset className="min-w-0">')
  })

  it('sem job ativo mostra só a Fila discreta, sem selo de erro', () => {
    montar(<DockJobs />)
    expect(screen.queryByTestId('barra-job-ativo')).toBeNull()
    expect(screen.queryByTestId('alerta-erros')).toBeNull()
    expect(screen.getByTestId('abrir-painel')).toHaveTextContent('Fila (0)')
  })

  it('altura fixa do dock comporta o job ativo numa linha compacta', () => {
    pôr_fila([job({ nome: 'render_video', referencia: 'video:p1:cena_2', progresso: 35, etapa: 'Gerando quadros', gpu: 'cuda' })])
    montar(<DockJobs />)
    expect(screen.getByTestId('barra-global').tagName).toBe('DIV')
    const ativo = screen.getByTestId('barra-job-ativo')
    expect(ativo.className).toContain('flex')
    expect(within(ativo).getByTestId('progresso-job')).toBeInTheDocument()
    expect(within(ativo).queryByTestId('progresso-etapa')).toBeNull()
  })

  it('botão da fila conta só pendentes e ativos', () => {
    pôr_fila([
      job({ id: 'a' }),
      job({ id: 'p1', status: 'pendente' }),
      job({ id: 'p2', status: 'pendente' }),
      ...[1, 2, 3, 4, 5].map((n) => job({ id: `c${n}`, status: 'concluido' })),
      job({ id: 'e', status: 'erro' }),
      job({ id: 'i', status: 'interrompido' }),
    ])
    montar(<DockJobs />)
    expect(screen.getByTestId('abrir-painel')).toHaveTextContent('Fila (3)')
  })

  it('alerta de erros aparece com a contagem e some sem erros', () => {
    pôr_fila([job({ id: 'e1', status: 'erro' }), job({ id: 'e2', status: 'erro' })])
    const { unmount } = montar(<DockJobs />)
    expect(screen.getByTestId('alerta-erros')).toHaveTextContent('2 com erro')
    unmount()

    pôr_fila([job({ id: 'e1', status: 'erro' }), job({ id: 'e2', status: 'pendente' })])
    const segundo = montar(<DockJobs />)
    expect(screen.getByTestId('alerta-erros')).toHaveTextContent('1 com erro')
    segundo.unmount()

    pôr_fila([job({ id: 'e1', status: 'pendente' })])
    montar(<DockJobs />)
    expect(screen.queryByTestId('alerta-erros')).toBeNull()
  })

  it('clicar no alerta navega para /jobs?status=erro e o toast tem Ver jobs', async () => {
    pôr_fila([job({ id: 'e1', status: 'erro' })])
    const { roteador } = montar(<DockJobs />, '/', [{ path: '/jobs', element: <div /> }])
    await userEvent.click(screen.getByTestId('alerta-erros'))
    expect(roteador.state.location.pathname).toBe('/jobs')
    expect(roteador.state.location.search).toBe('?status=erro')

    await act(async () => {
      await roteador.navigate('/')
    })
    await screen.findByTestId('alerta-erros')
    act(() => observador?.(job({ id: 'e1', status: 'erro', mensagem: 'falhou' }), 'executando'))
    expect(await screen.findByTestId('toast-mensagem')).toHaveTextContent('falhou')
    expect(screen.getByTestId('toast-ver-fila')).toBeInTheDocument()
    await userEvent.click(screen.getByTestId('toast-ver-jobs'))
    expect(roteador.state.location.pathname).toBe('/jobs')
  })
})

describe('gaveta_fila', () => {
  it('lista os grupos, cancela o pendente e retoma o interrompido', async () => {
    const cancelar = vi.fn(async (_id: string) => {})
    const retomar = vi.fn(async (_id: string) => {})
    pôr_fila(
      [
        job({ nome: 'render_video', referencia: 'video:p1:cena_1', progresso: 35 }),
        job({ id: 'j2', nome: 'render_video', status: 'pendente', progresso: 0, referencia: 'video:p1:cena_2' }),
        job({ id: 'j3', nome: 'render_video', status: 'interrompido', cancelado_em: 1, referencia: 'video:p1:cena_3' }),
      ],
      { cancelar, retomar },
    )
    montar(<GavetaFila on_erro={() => {}} />)
    const titulos = screen.getAllByTestId('painel-grupo').map((g) => g.getAttribute('data-grupo'))
    expect(titulos).toEqual(['Em execução', 'Pendentes', 'Interrompidos'])

    await userEvent.click(screen.getByLabelText('Cancelar Vídeo · cena 2'))
    expect(cancelar).toHaveBeenCalledWith('j2')
    await userEvent.click(screen.getByTestId('retomar-job'))
    expect(retomar).toHaveBeenCalledWith('j3')
  })

  it('modelo-padrao 5.3: sugestão de sem modelo tem link para /sistema; outra sugestão não', () => {
    pôr_fila([
      job({ id: 'j7', status: 'erro', mensagem: 'x', sugestao: SUGESTAO_SEM_MODELO_IA }),
      job({ id: 'j8', status: 'erro', mensagem: 'y', sugestao: 'Tente outra GPU' }),
    ])
    montar(<GavetaFila on_erro={() => {}} />)
    const links = screen.getAllByRole('link', { name: 'Abrir Sistema' })
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAttribute('href', '/sistema')
  })

  it('fila vazia mostra a mensagem', () => {
    montar(<GavetaFila on_erro={() => {}} />)
    expect(screen.getByTestId('painel-vazio')).toHaveTextContent('Nenhum job na fila.')
  })

  it('job em erro tem Retomar e Ver todos leva a /jobs', async () => {
    const retomar = vi.fn(async (_id: string) => {})
    pôr_fila([job({ id: 'j9', nome: 'render_video', status: 'erro', mensagem: 'falhou' })], { retomar })
    const { roteador } = montar(<GavetaFila on_erro={() => {}} />, '/', [{ path: '/jobs', element: <div /> }])
    expect(screen.getByTestId('painel-erro-mensagem')).toHaveTextContent('falhou')
    await userEvent.click(screen.getByTestId('retomar-job'))
    expect(retomar).toHaveBeenCalledWith('j9')
    await userEvent.click(screen.getByTestId('ver-todos-jobs'))
    expect(roteador.state.location.pathname).toBe('/jobs')
  })
})

describe('debug_console', () => {
  const registrar = (mensagem: string) => {
    const alvo = globalThis as unknown as { addDebugLog: (m: string, t: string) => void }
    act(() => alvo.addDebugLog(mensagem, 'info'))
  }

  it('não renderiza nada fora de DEV, mesmo com logs', () => {
    vi.stubEnv('DEV', false)
    const { container } = render(<DebugConsole />)
    registrar('log de teste')
    expect(container).toBeEmptyDOMElement()
    expect(erro).not.toHaveBeenCalled()
  })

  it('renderiza em DEV com ícone SVG válido no botão de limpar', () => {
    vi.stubEnv('DEV', true)
    render(<DebugConsole />)
    registrar('log de teste')
    expect(screen.getByText(/DEBUG CONSOLE/)).toBeInTheDocument()
    const botao = screen.getByRole('button', { name: 'Limpar console de depuração' })
    expect(botao.querySelector('svg')).not.toBeNull()
    expect(erro).not.toHaveBeenCalled()
  })
})

describe('shell no App', () => {
  async function montar_app(inicial = '/inicio') {
    const { rotas } = await import('@/router')
    const roteador = createMemoryRouter(rotas, { initialEntries: [inicial] })
    render(<RouterProvider router={roteador} />)
    await screen.findByTestId('app-react')
    return roteador
  }

  it('rota raiz redireciona para /inicio', async () => {
    const roteador = await montar_app('/')
    await waitFor(() => expect(roteador.state.location.pathname).toBe('/inicio'))
  })

  it('/sistema existe com id sistema e as rotas trazem handle.migalha', async () => {
    const { rotas } = await import('@/router')
    const filhas = rotas[0].children ?? []
    expect(filhas.find((r) => r.path === 'sistema')?.id).toBe('sistema')
    expect((filhas.find((r) => r.id === 'canais')?.handle as { migalha: string }).migalha).toBe('Canais')
  })

  it('compõe topo, dock e fila; debug console oculto fora de DEV', async () => {
    vi.stubEnv('DEV', false)
    await montar_app()
    expect(screen.getByTestId('topo')).toBeInTheDocument()
    expect(screen.getByTestId('barra-global')).toBeInTheDocument()
    act(() => (globalThis as unknown as { addDebugLog?: (m: string, t: string) => void }).addDebugLog?.('x', 'info'))
    expect(screen.queryByText(/DEBUG CONSOLE/)).toBeNull()
    expect(sem_lixo()).toEqual([])
    expect(erro).not.toHaveBeenCalled()
  })

  it('debug console presente em DEV', async () => {
    vi.stubEnv('DEV', true)
    await montar_app()
    act(() => (globalThis as unknown as { addDebugLog: (m: string, t: string) => void }).addDebugLog('x', 'info'))
    expect(screen.getByText(/DEBUG CONSOLE/)).toBeInTheDocument()
  })
})
