// Tarefa 6.2 (frontend-react) · layout do projeto e aba Episódios (porte de testes/ui/layout_projeto,
// aba_episodios, kanban_episodios e card_episodio_kanban; kanban_coluna é função pura, sem porte).
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  listar_episodios: vi.fn(),
  obter_projeto: vi.fn(),
  listar_cenas: vi.fn(),
  listar_personagens: vi.fn(),
  obter_pipeline: vi.fn(),
  obter_estado_render: vi.fn(),
  obter_estado_voz: vi.fn(),
}))
vi.mock('@/api', async (original) => ({ ...(await original<typeof import('@/api')>()), ...api }))

import LayoutProjeto from '@/telas/projeto/layout_projeto'
import AbaEpisodios from '@/telas/projeto/aba_episodios'
import { KanbanEpisodios } from '@/componentes/serie/kanban_episodios'
import { CardEpisodioKanban } from '@/componentes/serie/card_episodio_kanban'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'
import { reiniciar_fila, useFilaStore } from '@/stores/fila'
import { formato_da_serie_teste } from '../../apoio/formato_padrao'

let erro: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erro = vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.values(api).forEach((f) => f.mockReset())
  reiniciar_projeto_atual()
  reiniciar_fila()
})
afterEach(() => {
  expect(erro).not.toHaveBeenCalled()
  erro.mockRestore()
})

function sem_vazamento(c: HTMLElement) {
  expect(c.textContent).not.toContain('title=')
  expect(c.textContent).not.toContain('data-testid=')
}

const base = { resumo: 'r', duracao_s: 10, momentos: ['a'], concluido: false, memoria: null, final: { existe: false, desatualizado: false } }
const ep1 = { ...base, numero: 1, titulo: 'Ep 1', cenas: 1, estado: 'pronto' }
const ep2 = { ...base, numero: 2, titulo: 'Ep 2', cenas: 0, estado: 'pendente' }
const cena = { id: 1, ordem: 1, episodio: 1, descricao: 'Cena', texto_fala: 'Oi', duracao_s: 5 }

function job(status: string, extra: object = {}) {
  return {
    id: 'j1', nome: 'gerar_enredo', gpu: null, prioridade: 'interativo', status, mensagem: null, sugestao: null,
    referencia: 'enredo:p1:ep_2', progresso: 0, etapa: null, cancelado_em: null, criado_em: 1, ...extra,
  }
}

describe('layout_projeto', () => {
  function preparar(projeto: object = {}) {
    api.obter_pipeline.mockResolvedValue({ etapas: [] })
    api.listar_cenas.mockResolvedValue([])
    api.listar_personagens.mockResolvedValue([])
    api.listar_episodios.mockResolvedValue({ plano_aprovado: true, episodios: [ep1, ep2] })
    api.obter_projeto.mockResolvedValue({ id: 'p1', titulo: 'Lenda', modo_voz: 'narrado', formato: formato_da_serie_teste(8), documento_nome: null, ...projeto })
  }
  function montar(caminho: string) {
    const router = createMemoryRouter(
      [
        {
          path: '/projetos/:id',
          element: <LayoutProjeto />,
          children: [
            { path: 'episodios', element: <p>aba episodios</p> },
            { path: 'episodios/:n', element: <p>editor</p> },
            { path: 'plano', element: <p>aba plano</p> },
          ],
        },
      ],
      { initialEntries: [caminho] },
    )
    return { router, ...render(<RouterProvider router={router} />) }
  }

  it('mostra container, cinco abas com testids e a aba Episódios ativa', async () => {
    preparar()
    const { container } = montar('/projetos/p1/episodios')
    expect(await screen.findByTestId('layout-projeto')).toBeInTheDocument()
    expect(await screen.findByText('aba episodios')).toBeInTheDocument()
    for (const nome of ['episodios', 'personagens', 'plano', 'videos', 'configuracoes']) {
      expect(screen.getByTestId(`aba-${nome}`), nome).toBeInTheDocument()
    }
    expect(screen.getByTestId('aba-episodios')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByTestId('aba-plano')).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('heading', { name: 'Lenda' })).toBeInTheDocument()
    sem_vazamento(container)
  })

  it('em episodios/:n as abas continuam e Episódios fica ativa', async () => {
    preparar()
    montar('/projetos/p1/episodios/2')
    expect(await screen.findByText('editor')).toBeInTheDocument()
    expect(screen.getByTestId('aba-episodios')).toHaveAttribute('aria-current', 'page')
  })

  it('clicar numa aba navega para ela', async () => {
    preparar()
    const { router } = montar('/projetos/p1/episodios')
    await screen.findByText('aba episodios')
    await userEvent.click(screen.getByTestId('aba-plano'))
    expect(router.state.location.pathname).toBe('/projetos/p1/plano')
    expect(await screen.findByText('aba plano')).toBeInTheDocument()
  })

  it('resumo: "N episódios" e, com documento, "Documento · N episódios · até M min"', async () => {
    preparar()
    const a = montar('/projetos/p1/episodios')
    expect(await screen.findByTestId('resumo-projeto')).toHaveTextContent(/^2 episódios$/)
    a.unmount()

    reiniciar_projeto_atual()
    preparar({ documento_nome: 'livro.pdf' })
    montar('/projetos/p1/episodios')
    expect(await screen.findByTestId('resumo-projeto')).toHaveTextContent('Documento · 2 episódios · até 8 min')
  })

  it('carrega o projeto do :id; enquanto não chega mostra carregando', async () => {
    preparar()
    montar('/projetos/p1/episodios')
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
    await screen.findByTestId('resumo-projeto')
    expect(api.obter_projeto).toHaveBeenCalledWith('p1')
  })

  it('erro ao carregar mostra a mensagem e "Tentar de novo" recarrega', async () => {
    preparar()
    api.obter_projeto.mockRejectedValueOnce(new Error('Projeto fora do ar'))
    montar('/projetos/p1/episodios')
    expect(await screen.findByText('Projeto fora do ar')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByTestId('resumo-projeto')).toBeInTheDocument()
    expect(api.obter_projeto).toHaveBeenCalledTimes(2)
  })
})

describe('aba_episodios', () => {
  function montar() {
    useProjetoAtualStore.setState({
      id: 'p1',
      projeto: { id: 'p1', titulo: 'Lenda' } as never,
      episodios: [ep1, ep2] as never,
      cenas: [cena] as never,
      estado_render: { cenas: [{ ordem: 1, imagem: false, video: false }] } as never,
      estado_voz: { cenas: [{ ordem: 1, audio: true, desatualizada: false }] } as never,
    })
    const recarregar = vi.fn().mockResolvedValue(undefined)
    useProjetoAtualStore.setState({ recarregar })
    // Os observadores só disparam pelo SSE; captura o callback para chamá-lo no teste.
    let observador: (j: unknown, anterior: string | null) => void = () => {}
    const desligar = vi.fn()
    useFilaStore.setState({
      observar: ((fn: typeof observador) => {
        observador = fn
        return desligar
      }) as never,
    })
    const router = createMemoryRouter(
      [
        { path: '/projetos/:id/episodios', element: <AbaEpisodios /> },
        { path: '/projetos/:id/episodios/:n', element: <p>editor do episodio</p> },
      ],
      { initialEntries: ['/projetos/p1/episodios'] },
    )
    const r = render(<RouterProvider router={router} />)
    return { ...r, router, recarregar, desligar, notificar: (j: unknown, a: string | null) => observador(j, a) }
  }
  const coluna = (id: string) => within(screen.getByTestId(`coluna-${id}`))

  it('monta o kanban: ep 1 em Mídia, ep 2 em Planejado', async () => {
    const { container } = montar()
    expect(coluna('midia').getByText(/Ep 1/)).toBeInTheDocument()
    expect(coluna('planejado').getByText(/Ep 2/)).toBeInTheDocument()
    sem_vazamento(container)
  })

  it('clicar no card navega para o episódio', async () => {
    const { router } = montar()
    await userEvent.click(coluna('midia').getByRole('button'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/projetos/p1/episodios/1'))
  })

  it('job de cenas executando deixa o ep em Cenas; ao terminar recarrega o store', async () => {
    const { notificar, recarregar } = montar()
    act(() => useFilaStore.setState({ jobs: [job('executando')] as never }))
    expect(coluna('cenas').getByText(/Ep 2/)).toBeInTheDocument()
    act(() => useFilaStore.setState({ jobs: [job('concluido')] as never }))
    notificar(job('concluido'), 'executando')
    await waitFor(() => expect(recarregar).toHaveBeenCalledTimes(1))
  })

  it('job com erro mostra a mensagem no card do episódio', async () => {
    montar()
    act(() => useFilaStore.setState({ jobs: [job('erro', { mensagem: 'Falhou o modelo' })] as never }))
    expect(coluna('planejado').getByText(/Falhou o modelo/)).toBeInTheDocument()
  })

  it('ao desmontar desliga o observador da fila', () => {
    const { unmount, desligar } = montar()
    unmount()
    expect(desligar).toHaveBeenCalledTimes(1)
  })
})

describe('kanban_episodios', () => {
  const ep = (numero: number, extra: Record<string, unknown> = {}) => ({
    numero, titulo: `Episódio ${numero}`, resumo: '', cenas: 0, duracao_s: 0, estado: 'pendente',
    momentos: [], concluido: false, memoria: null, final: { existe: false, desatualizado: false }, ...extra,
  })
  const cena_de = (episodio: number, ordem: number) => ({ ordem, episodio, descricao: 'x', texto_fala: 'fala', duracao_s: 4 })
  function kanban(extra: Record<string, unknown> = {}, on_abrir = vi.fn()) {
    const props = { episodios: [], cenas: [], estado_render: null, estado_voz: null, jobs_ativos: [], erros: {}, proximo: null, ...extra }
    return { on_abrir, ...render(<KanbanEpisodios {...(props as unknown as React.ComponentProps<typeof KanbanEpisodios>)} on_abrir={on_abrir} />) }
  }

  it('Erro no card: mostra "Erro" com a mensagem e clicar chama on_abrir com 1', async () => {
    const { on_abrir } = kanban({ episodios: [ep(1)], erros: { 1: 'falhou o TTS' } })
    const card = screen.getByTestId('card-episodio-1')
    expect(card).toHaveTextContent('Erro')
    expect(card).toHaveTextContent('falhou o TTS')
    await userEvent.click(card)
    expect(on_abrir).toHaveBeenCalledWith(1)
  })

  it('Planejado recolhido: 46 sem cenas -> 5 cards e "+41"; clicar mostra 46', async () => {
    const { container } = kanban({ episodios: Array.from({ length: 46 }, (_, i) => ep(i + 1)) })
    const col = () => screen.getByTestId('coluna-planejado')
    expect(col().querySelectorAll('[data-testid^="card-episodio-"]')).toHaveLength(5)
    expect(screen.getByTestId('planejado-mais')).toHaveTextContent('+41')
    await userEvent.click(screen.getByTestId('planejado-mais'))
    expect(col().querySelectorAll('[data-testid^="card-episodio-"]')).toHaveLength(46)
    expect(screen.queryByTestId('planejado-mais')).toBeNull()
    sem_vazamento(container)
  })

  it('coluna pelo estado: ep 1 com cenas e sem imagem fica em Mídia', () => {
    kanban({ episodios: [ep(1, { cenas: 2 })], cenas: [cena_de(1, 1), cena_de(1, 2)] })
    expect(within(screen.getByTestId('coluna-midia')).getByTestId('card-episodio-1')).toBeInTheDocument()
    expect(screen.getByTestId('card-episodio-1')).toHaveTextContent('voz 0/2 · imagem 0/2')
  })

  it('destaque no próximo', () => {
    kanban({ episodios: [ep(1), ep(2)], proximo: 2 })
    expect(screen.getByTestId('card-episodio-2').className).toContain('card-ep--destaque')
    expect(screen.getByTestId('card-episodio-1').className).not.toContain('card-ep--destaque')
  })

  it('totais das colunas', () => {
    kanban({ episodios: [ep(1), ep(2), ep(3, { concluido: true })] })
    expect(screen.getByTestId('coluna-planejado')).toHaveTextContent('Planejado')
    expect(screen.getByTestId('coluna-planejado')).toHaveTextContent('2')
    expect(screen.getByTestId('coluna-concluido')).toHaveTextContent('1')
    expect(document.querySelectorAll('[data-testid^="coluna-"]')).toHaveLength(6)
  })
})

describe('card_episodio_kanban · termos sem fonte', () => {
  function card(extra: object = {}) {
    const episodio = {
      numero: 1, titulo: 'Início', resumo: 'r', cenas: 3, duracao_s: 60, estado: 'pronto', momentos: [],
      concluido: false, memoria: null, final: { existe: false, desatualizado: false }, paginas: '1–3', ...extra,
    }
    return render(
      <CardEpisodioKanban
        episodio={episodio as never}
        coluna="midia"
        progresso={{ voz_prontas: 0, voz_total: 3, imagens_prontas: 0, total: 3 }}
        gerando={false}
        erro={null}
        destaque={false}
        duracao_s={60}
        on_abrir={() => {}}
      />,
    )
  }

  it('mostra o aviso com a contagem', () => {
    card({ termos_sem_fonte: 2 })
    expect(screen.getByTestId('aviso-termos-sem-fonte')).toHaveTextContent('2 termo(s) sem fonte no documento')
    expect(screen.getByTestId('card-episodio-1')).toHaveTextContent('Páginas 1–3')
    expect(screen.getByTestId('card-episodio-1')).toHaveTextContent('3 cenas · 1:00')
  })

  it('sem termos (0 ou ausente) não mostra o aviso', () => {
    const a = card({ termos_sem_fonte: 0 })
    expect(screen.queryByTestId('aviso-termos-sem-fonte')).toBeNull()
    a.unmount()
    card()
    expect(screen.queryByTestId('aviso-termos-sem-fonte')).toBeNull()
  })

  it('Enter no card chama on_abrir', async () => {
    const on_abrir = vi.fn()
    const episodio = { numero: 4, titulo: 'T', cenas: 1, paginas: null, final: { existe: true, desatualizado: true } }
    render(
      <CardEpisodioKanban episodio={episodio as never} coluna="final" progresso={{ voz_prontas: 0, voz_total: 0, imagens_prontas: 0, total: 0 }}
        gerando erro={null} destaque={false} duracao_s={0} on_abrir={on_abrir} />,
    )
    const c = screen.getByTestId('card-episodio-4')
    expect(c).toHaveTextContent('vídeo final desatualizado')
    expect(c).toHaveTextContent('Gerando')
    c.focus()
    await userEvent.keyboard('{Enter}')
    expect(on_abrir).toHaveBeenCalledTimes(1)
  })
})

// O quadro conta "imagem N/M" pelo estado de render: ele tem que vir já na abertura da série,
// não só depois que algum job termina.
describe('carregar a série traz o estado de mídia', () => {
  it('estado_render e estado_voz chegam no carregar, sem esperar job', async () => {
    api.obter_projeto.mockResolvedValue({ id: 'p1', titulo: 'P' })
    api.listar_cenas.mockResolvedValue([cena])
    api.listar_personagens.mockResolvedValue([])
    api.obter_pipeline.mockResolvedValue({ etapas: [] })
    api.listar_episodios.mockResolvedValue({ plano_aprovado: true, episodios: [ep1] })
    const render_ = { cenas: [{ ordem: 1, imagem: true, imagem_desatualizada: false, video: false, video_desatualizado: false }] }
    const voz = { cenas: [{ ordem: 1, audio: true, desatualizada: false }] }
    api.obter_estado_render.mockResolvedValue(render_)
    api.obter_estado_voz.mockResolvedValue(voz)
    await useProjetoAtualStore.getState().carregar('p1')
    await waitFor(() => expect(useProjetoAtualStore.getState().estado_render).toEqual(render_))
    expect(useProjetoAtualStore.getState().estado_voz).toEqual(voz)
  })
})
