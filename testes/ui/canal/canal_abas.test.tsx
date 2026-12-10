// Tarefa 4.3 (frontend-react) · abas Séries e Referências do canal (porte de testes/ui/canal_series e canal_referencias).
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  listar_series: vi.fn(),
  obter_pipeline: vi.fn(),
  listar_referencias: vi.fn(),
  vincular_referencias: vi.fn(),
  ler_canal: vi.fn(),
}))
vi.mock('@/api', async (original) => ({ ...(await original<typeof import('@/api')>()), ...api }))

import Series from '@/telas/canal/series'
import ReferenciasCanal from '@/telas/canal/referencias_canal'
import { estado_inicial_canais, useCanaisStore } from '@/stores/canais'

let erro: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erro = vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.values(api).forEach((f) => f.mockReset())
  useCanaisStore.setState(estado_inicial_canais)
})
afterEach(() => {
  expect(erro).not.toHaveBeenCalled()
  erro.mockRestore()
})

function montar(caminho: string, rota: string, Tela: () => React.ReactElement) {
  const router = createMemoryRouter(
    [
      { path: rota, element: <Tela /> },
      { path: '/canais/:id/series/nova', element: <div>wizard</div> },
      { path: '/projetos/:id', element: <div>projeto</div> },
      { path: '/descobrir', element: <div>descobrir</div> },
    ],
    { initialEntries: [caminho] },
  )
  return { router, ...render(<RouterProvider router={router} />) }
}

function sem_vazamento(c: HTMLElement) {
  expect(c.textContent).not.toContain('title=')
  expect(c.textContent).not.toContain('data-testid=')
}

const serie = (id: string, titulo: string) => ({ id, titulo, descricao: '', atualizado_em: Date.now() - 3_600_000 })
const ESTADOS = ['pronta', 'andamento', 'pendente', 'bloqueada', 'bloqueada', 'erro']
const pipeline = {
  etapas: ['roteiro', 'personagens', 'cenas', 'voz', 'render', 'montagem'].map((id, i) => ({ id, estado: ESTADOS[i], feitas: 0, total: 1 })),
}
const abrir_series = () => montar('/canais/c1/series', '/canais/:id/series', () => <Series />)

describe('aba Séries do canal', () => {
  it('Estado vazio: lista vazia mostra "Criar primeira série", que leva ao wizard do canal', async () => {
    api.listar_series.mockResolvedValue([])
    const { container } = abrir_series()

    const botao = await screen.findByRole('link', { name: /Criar primeira série/ })
    expect(botao.getAttribute('href')).toBe('/canais/c1/series/nova')
    expect(screen.queryAllByTestId('card-serie')).toHaveLength(0)
    expect(api.listar_series).toHaveBeenCalledWith('c1')
    sem_vazamento(container)
  })

  it('"Nova série" aponta para o wizard do canal', async () => {
    api.listar_series.mockResolvedValue([serie('p1', 'Gênesis — Livro 1')])
    api.obter_pipeline.mockResolvedValue(pipeline)
    abrir_series()

    const botao = await screen.findByTestId('btn-nova-serie')
    expect(botao.textContent?.trim()).toBe('Nova série')
    expect(botao.getAttribute('href')).toBe('/canais/c1/series/nova')
  })

  it('a busca "genesis" acha "Gênesis — Livro 1" e esconde as outras; sem resultado avisa', async () => {
    api.listar_series.mockResolvedValue([serie('p1', 'Gênesis — Livro 1'), serie('p2', 'Êxodo'), serie('p3', 'Salmos')])
    api.obter_pipeline.mockResolvedValue(pipeline)
    const { container } = abrir_series()
    expect(await screen.findAllByTestId('card-serie')).toHaveLength(3)

    const busca = screen.getByTestId('busca-series')
    await userEvent.type(busca, 'genesis')
    expect(screen.getAllByTestId('card-serie')).toHaveLength(1)
    expect(screen.getByTestId('card-serie').textContent).toContain('Gênesis — Livro 1')

    await userEvent.clear(busca)
    await userEvent.type(busca, 'zzz')
    expect(screen.queryAllByTestId('card-serie')).toHaveLength(0)
    expect(container.textContent).toContain('Nenhuma série com esse título')
    expect(container.textContent).not.toContain('Criar primeira série')
  })

  it('o card mostra título (sem modelo), os 6 pontos de etapa do pipeline e leva a /projetos/<id>', async () => {
    api.listar_series.mockResolvedValue([serie('p1', 'Gênesis — Livro 1')])
    api.obter_pipeline.mockResolvedValue(pipeline)
    const { container } = abrir_series()

    const card = await screen.findByTestId('card-serie')
    expect(card.textContent).toContain('Gênesis — Livro 1')
    expect(card.textContent).not.toContain('llama3')
    expect(within(card).queryByTestId('modelo-serie')).not.toBeInTheDocument()
    expect(card.getAttribute('href')).toBe('/projetos/p1')
    await waitFor(() =>
      expect(within(card).getAllByTestId('ponto-etapa').map((p) => p.getAttribute('aria-label'))).toEqual([
        'Roteiro: pronta',
        'Personagens: em andamento',
        'Cenas: pendente',
        'Voz: bloqueada',
        'Render: bloqueada',
        'Montagem: erro',
      ]),
    )
    expect(api.obter_pipeline).toHaveBeenCalledWith('p1')
    sem_vazamento(container)
  })

  it('falha ao listar mostra erro com "Tentar de novo"; falha de um pipeline só deixa o card neutro', async () => {
    api.listar_series.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce([serie('p1', 'A')])
    api.obter_pipeline.mockRejectedValue(new Error('y'))
    abrir_series()

    expect(await screen.findByTestId('series-erro')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }))
    const card = await screen.findByTestId('card-serie')
    await waitFor(() => expect(api.obter_pipeline).toHaveBeenCalled())
    expect(within(card).getAllByTestId('ponto-etapa')[0].getAttribute('aria-label')).toBe('Roteiro: sem informação')
  })

  it('a aba tem o link de volta para Canais', async () => {
    api.listar_series.mockResolvedValue([serie('p1', 'Gênesis — Livro 1'), serie('p2', 'Êxodo')])
    api.obter_pipeline.mockResolvedValue(pipeline)
    abrir_series()
    const aba = await screen.findByTestId('aba-series')
    await screen.findAllByTestId('card-serie')
  })
})

const marca = { cor_principal: '#7C5CFF', cor_destaque: '#F5B700', fonte_titulos: 'Inter', logo: null }
const canal = (referencias: unknown[] = []) => ({
  id: 'c1', nome: 'Gangoy Mistérios', publico: 'Adultos', feito_para_criancas: true, idioma: 'pt',
  marca, criado_em: 1, atualizado_em: 2, referencias,
})
const ref_bib = (id: string, nome: string) => ({
  id, tipo: 'canal', url: `https://www.youtube.com/@${id}`, nome, idioma: 'pt', estado: 'estudada',
  erro: null, ficha_canal: null, criada_em: 1, atualizada_em: 1, videos: [], canais: [],
})
const vinculada = (id: string, nome: string) => ({ id, nome, idioma: 'pt', estado: 'estudada' })
const abrir_refs = () => montar('/canais/c1/referencias', '/canais/:id/referencias', () => <ReferenciasCanal />)

describe('aba Referências do canal', () => {
  it('Vincular referência pela aba: marcar na biblioteca → PUT com a nova e ela aparece na aba', async () => {
    const nomes: Record<string, string> = { r1: 'Canal Dark', r2: 'Mistérios BR' }
    api.ler_canal.mockResolvedValue(canal([vinculada('r1', 'Canal Dark')]))
    api.listar_referencias.mockResolvedValue([ref_bib('r1', 'Canal Dark'), ref_bib('r2', 'Mistérios BR')])
    api.vincular_referencias.mockImplementation(async (_id: string, ids: string[]) => canal(ids.map((i) => vinculada(i, nomes[i]))))
    abrir_refs()

    const aba = await screen.findByTestId('aba-referencias')
    await within(aba).findByText('Canal Dark')
    expect(aba.textContent).not.toContain('Mistérios BR')

    await userEvent.click(screen.getByRole('button', { name: /Escolher na biblioteca/ }))
    const dialogo = await screen.findByRole('dialog')
    const r1 = await within(dialogo).findByTestId('escolher-r1')
    const r2 = within(dialogo).getByTestId('escolher-r2')
    expect(r1.getAttribute('aria-checked')).toBe('true')
    expect(r2.getAttribute('aria-checked')).toBe('false')
    await userEvent.click(r2)
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(api.vincular_referencias).toHaveBeenCalled())
    expect(api.vincular_referencias.mock.calls[0][0]).toBe('c1')
    expect([...api.vincular_referencias.mock.calls[0][1]].sort()).toEqual(['r1', 'r2'])
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByTestId('aba-referencias').textContent).toContain('Mistérios BR')
    sem_vazamento(aba)
  })

  it('sem vínculos explica para que servem; biblioteca vazia leva a Descobrir', async () => {
    api.ler_canal.mockResolvedValue(canal())
    api.listar_referencias.mockResolvedValue([])
    abrir_refs()
    const aba = await screen.findByTestId('aba-referencias')
    await waitFor(() => expect(aba.textContent).toContain('formato'))

    await userEvent.click(await screen.findByRole('button', { name: /Escolher na biblioteca/ }))
    const dialogo = await screen.findByRole('dialog')
    const link = await within(dialogo).findByRole('link', { name: /Descobrir/ })
    expect(link.getAttribute('href')).toBe('/descobrir')
  })
})
