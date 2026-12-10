// frontend-react · 4.5 · Tela Jobs: histórico paginado, filtro, ações e recarga (porte de testes/ui/tela_jobs.test.ts).
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RouterProvider, createMemoryRouter } from 'react-router'

const api = vi.hoisted(() => ({
  historico_jobs: vi.fn(),
  listar_projetos: vi.fn(),
  cancelar_job: vi.fn(),
  retomar_job: vi.fn(),
  descartar_job: vi.fn(),
  limpar_jobs_concluidos: vi.fn(),
}))
vi.mock('@/api', () => {
  class ErroApi extends Error {}
  return { ErroApi, ...api }
})

import { SUGESTAO_SEM_MODELO_IA } from '@compartilhado/contratos/modelo_ia'
import Jobs from '@/telas/jobs'
import { reiniciar_fila, useFilaStore } from '@/stores/fila'
import type { JobFila } from '@/stores/fila'

const T0 = new Date(2026, 0, 5, 14, 30, 0).getTime()

function job(id: string, status: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    nome: 'render_imagem',
    gpu: '0',
    prioridade: 'batch',
    status,
    mensagem: null,
    sugestao: null,
    referencia: null,
    projeto_id: 'p1',
    criado_em: T0,
    finalizado_em: null,
    ...extra,
  }
}

const todos = [
  job('j-pend', 'pendente'),
  job('j-exec', 'executando'),
  job('j-ok', 'concluido', { finalizado_em: T0 + 125_000 }),
  job('j-erro', 'erro', { mensagem: 'Falhou ao gerar', sugestao: 'Tente outra GPU' }),
]

function resposta(jobs: unknown[], total = jobs.length, pagina = 1) {
  return { jobs, total, pagina, por_pagina: 50 }
}

let erro_console: ReturnType<typeof vi.spyOn>

async function montar_tela(url = '/jobs') {
  const router = createMemoryRouter([{ path: '/jobs', element: <Jobs /> }], { initialEntries: [url] })
  const r = render(<RouterProvider router={router} />)
  await waitFor(() => expect(api.historico_jobs).toHaveBeenCalled())
  await act(async () => {})
  return { ...r, router, user: userEvent.setup() }
}

const linhas = () => screen.queryAllByTestId(/^linha-/)
const linha = (id: string) => screen.getByTestId(`linha-${id}`)
const barra = () => screen.queryByTestId('barra-lote')

beforeEach(() => {
  erro_console = vi.spyOn(console, 'error').mockImplementation(() => {})
  reiniciar_fila()
  for (const f of Object.values(api)) f.mockReset()
  api.listar_projetos.mockResolvedValue([{ id: 'p1', titulo: 'Meu Projeto' }])
  api.historico_jobs.mockImplementation(async (_p: number, status?: string) =>
    resposta(status ? todos.filter((j) => j.status === status) : todos),
  )
  api.limpar_jobs_concluidos.mockResolvedValue({ removidos: 1 })
})

afterEach(() => {
  vi.useRealTimers()
  expect(erro_console).not.toHaveBeenCalled()
  erro_console.mockRestore()
})

describe('tela jobs', () => {
  it('modelo-padrao 5.3: job com a sugestão de sem modelo tem link para /sistema; outro não tem', async () => {
    todos.push(job('j-sem-modelo', 'erro', { mensagem: 'Nenhum modelo de IA foi escolhido.', sugestao: SUGESTAO_SEM_MODELO_IA }))
    try {
      await montar_tela()
      expect(within(linha('j-sem-modelo')).getByRole('link', { name: 'Abrir Sistema' })).toHaveAttribute('href', '/sistema')
      expect(within(linha('j-erro')).queryByRole('link', { name: 'Abrir Sistema' })).not.toBeInTheDocument()
    } finally {
      todos.pop()
    }
  })

  it('lista e filtro: só os com erro, com mensagem e sugestão', async () => {
    const { container, user } = await montar_tela()
    expect(api.historico_jobs).toHaveBeenCalledWith(1, undefined)
    expect(container.textContent).toContain('Meu Projeto')
    expect(linha('j-ok')).toBeInTheDocument()
    await user.click(screen.getByTestId('filtro-erro'))
    await waitFor(() => expect(api.historico_jobs).toHaveBeenLastCalledWith(1, 'erro'))
    await waitFor(() => expect(linhas()).toHaveLength(1))
    expect(linhas()[0]).toHaveTextContent('Falhou ao gerar')
    expect(linhas()[0]).toHaveTextContent('Tente outra GPU')
    expect(container.textContent).not.toContain('title=')
    expect(container.textContent).not.toContain('data-testid=')
  })

  it('troca de página: pede a página 2 com o filtro atual e mostra 3 páginas', async () => {
    api.historico_jobs.mockImplementation(async (p: number) => resposta(todos, 120, p))
    const { user } = await montar_tela()
    await user.click(screen.getByTestId('filtro-erro'))
    await waitFor(() => expect(api.historico_jobs).toHaveBeenLastCalledWith(1, 'erro'))
    const itens = () => within(screen.getByTestId('paginacao')).getAllByTestId(/^pagina-/)
    expect(itens()).toHaveLength(3)
    await user.click(itens()[1])
    await waitFor(() => expect(api.historico_jobs).toHaveBeenLastCalledWith(2, 'erro'))
  })

  it('ações por estado', async () => {
    await montar_tela()
    const acao = (id: string, a: string) => within(linha(id)).queryByTestId(a)
    expect(acao('j-pend', 'acao-cancelar')).toBeInTheDocument()
    expect(acao('j-exec', 'acao-cancelar')).toBeInTheDocument()
    expect(acao('j-erro', 'acao-tentar')).toHaveTextContent('Tentar de novo')
    expect(acao('j-erro', 'acao-descartar')).toBeInTheDocument()
    expect(acao('j-ok', 'acao-descartar')).toBeInTheDocument()
    expect(acao('j-ok', 'acao-cancelar')).not.toBeInTheDocument()
    expect(acao('j-pend', 'acao-descartar')).not.toBeInTheDocument()
  })

  it('projeto inexistente vira "—", existente mostra o título; término com duração', async () => {
    api.historico_jobs.mockResolvedValue(
      resposta([job('j-ok', 'concluido', { finalizado_em: T0 + 125_000 }), job('j-x', 'pendente', { projeto_id: 'sumiu' })]),
    )
    await montar_tela()
    await waitFor(() => expect(linha('j-ok')).toHaveTextContent('Meu Projeto'))
    expect(linha('j-ok')).toHaveTextContent('terminou 14:32 · 2 min 5 s')
    expect(linha('j-x')).toHaveTextContent('—')
    expect(linha('j-x')).not.toHaveTextContent('terminou')
  })

  it('job anterior à migration (término = criação) mostra só a hora, sem "0 s"', async () => {
    api.historico_jobs.mockResolvedValue(resposta([job('j-velho', 'concluido', { finalizado_em: T0 })]))
    await montar_tela()
    expect(linha('j-velho')).toHaveTextContent('terminou')
    expect(linha('j-velho')).not.toHaveTextContent('·')
  })

  it('filtro inicial lido de ?status=erro', async () => {
    await montar_tela('/jobs?status=erro')
    expect(api.historico_jobs).toHaveBeenCalledWith(1, 'erro')
    expect(api.historico_jobs).not.toHaveBeenCalledWith(1, undefined)
    await waitFor(() => expect(linhas()).toHaveLength(1))
  })

  it('filtro segue a query quando a tela já está aberta (alerta do dock)', async () => {
    const { router } = await montar_tela()
    api.historico_jobs.mockClear()
    await act(async () => {
      await router.navigate('/jobs?status=erro')
    })
    await waitFor(() => expect(api.historico_jobs).toHaveBeenCalledWith(1, 'erro'))
  })

  it('recarrega a página atual (debounce de 500 ms) quando um job muda ou é removido', async () => {
    await montar_tela()
    vi.useFakeTimers()
    api.historico_jobs.mockClear()
    act(() => {
      useFilaStore.getState().aplicar(job('j-pend', 'executando') as JobFila)
    })
    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(api.historico_jobs).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(500))
    expect(api.historico_jobs).toHaveBeenCalledTimes(1)
    act(() => {
      useFilaStore.setState({ jobs: useFilaStore.getState().jobs.slice(1) })
    })
    await act(() => vi.advanceTimersByTimeAsync(600))
    expect(api.historico_jobs).toHaveBeenCalledTimes(2)
  })

  it('limpar concluídos pede confirmação e só então chama a API', async () => {
    const { user } = await montar_tela()
    await user.click(screen.getByTestId('limpar-concluidos'))
    expect(api.limpar_jobs_concluidos).not.toHaveBeenCalled()
    // DialogoConfirmar (comum) não expõe data-testid: o botão de confirmar é achado pelo nome.
    const botao = await within(await screen.findByRole('dialog')).findByRole('button', { name: 'Limpar' })
    await user.click(botao)
    await waitFor(() => expect(api.limpar_jobs_concluidos).toHaveBeenCalledTimes(1))
  })

  describe('seleção e ações em lote', () => {
    const tres_erros = () => [
      job('e10', 'erro', { criado_em: T0 + 10 * 3_600_000 }),
      job('e9', 'erro', { criado_em: T0 + 9 * 3_600_000 }),
      job('e11', 'erro', { criado_em: T0 + 11 * 3_600_000 }),
    ]

    beforeEach(() => {
      api.retomar_job.mockResolvedValue(job('x', 'pendente'))
      api.descartar_job.mockResolvedValue(undefined)
    })

    it('selecionar todos + Descartar (3): só os finalizados, depois limpa a seleção', async () => {
      api.historico_jobs.mockResolvedValue(
        resposta([job('e1', 'erro'), job('e2', 'erro'), job('c1', 'concluido'), job('p1', 'pendente')]),
      )
      const { user } = await montar_tela()
      expect(barra()).not.toBeInTheDocument()
      await user.click(screen.getByTestId('selecionar-todos'))
      expect(barra()).toHaveTextContent('4 selecionados')
      expect(screen.getByTestId('lote-descartar')).toHaveTextContent('Descartar (3)')
      await user.click(screen.getByTestId('lote-descartar'))
      await waitFor(() => expect(api.descartar_job).toHaveBeenCalledTimes(3))
      const ids = api.descartar_job.mock.calls.map((c) => c[0]).sort()
      expect(ids).toEqual(['c1', 'e1', 'e2'])
      expect(api.descartar_job).not.toHaveBeenCalledWith('p1')
      await waitFor(() => expect(barra()).not.toBeInTheDocument())
    })

    it('Tentar de novo retoma por criado_em crescente', async () => {
      api.historico_jobs.mockResolvedValue(resposta(tres_erros()))
      const { user } = await montar_tela()
      for (const id of ['e10', 'e9', 'e11']) await user.click(screen.getByTestId(`selecionar-${id}`))
      expect(screen.getByTestId('lote-tentar')).toHaveTextContent('Tentar de novo (3)')
      await user.click(screen.getByTestId('lote-tentar'))
      await waitFor(() => expect(api.retomar_job).toHaveBeenCalledTimes(3))
      expect(api.retomar_job.mock.calls.map((c) => c[0])).toEqual(['e9', 'e10', 'e11'])
    })

    it('trocar de filtro limpa a seleção', async () => {
      const { user } = await montar_tela()
      await user.click(screen.getByTestId('selecionar-j-ok'))
      await user.click(screen.getByTestId('selecionar-j-erro'))
      expect(barra()).toHaveTextContent('2 selecionados')
      await user.click(screen.getByTestId('filtro-erro'))
      await waitFor(() => expect(barra()).not.toBeInTheDocument())
    })

    it('falha no meio do lote não interrompe as demais e é informada', async () => {
      api.historico_jobs.mockResolvedValue(resposta(tres_erros()))
      api.descartar_job.mockImplementation(async (id: string) => {
        if (id === 'e10') throw new Error('boom')
      })
      const { user } = await montar_tela()
      await user.click(screen.getByTestId('selecionar-todos'))
      await user.click(screen.getByTestId('lote-descartar'))
      await waitFor(() => expect(screen.getByTestId('erro-jobs')).toHaveTextContent('1 de 3 ações falharam.'))
      expect(api.descartar_job).toHaveBeenCalledTimes(3)
      expect(barra()).not.toBeInTheDocument()
    })
  })
})
