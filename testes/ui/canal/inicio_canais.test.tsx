// Tarefa 4.1 (frontend-react) · telas Início e Canais (porte de testes/ui/inicio.test.ts e canais.test.ts).
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RouterProvider, createMemoryRouter, useLocation } from 'react-router'
import Inicio from '@/telas/inicio'
import Canais from '@/telas/canais'
import { estado_inicial_canais, useCanaisStore } from '@/stores/canais'
import { reiniciar_fila } from '@/stores/fila'

const marca = { cor_principal: '#7C5CFF', cor_destaque: '#F5B700', fonte_titulos: 'Inter', logo: null }
const canal = (extra: Record<string, unknown> = {}) => ({
  id: 'c1',
  nome: 'Histórias da Fé',
  publico: '',
  feito_para_criancas: false,
  idioma: 'pt',
  marca,
  criado_em: 1,
  atualizado_em: 2,
  num_series: 3,
  ...extra,
})
const serie = (id: string, atualizado_em: number, canal_nome: string | null = 'Histórias da Fé') => ({
  id,
  titulo: `Série ${id}`,
  canal_id: canal_nome ? 'c1' : null,
  canal_nome,
  criado_em: 1,
  atualizado_em,
})
const job = (extra: Record<string, unknown> = {}) => ({
  id: 'j1',
  nome: 'gerar_enredo',
  gpu: null,
  prioridade: 'interativo',
  status: 'executando',
  mensagem: null,
  sugestao: null,
  referencia: null,
  progresso: 40,
  ...extra,
})

type Corpo = { status?: number; corpo: unknown }

function mockarApi(rotas: Record<string, Corpo>) {
  const fetchMock = vi.fn(async (url: string, init?: { method?: string }) => {
    const caminho = new URL(url).pathname
    const r = rotas[`${init?.method ?? 'GET'} ${caminho}`] ?? { status: 404, corpo: { erro: 'não encontrado' } }
    const status = r.status ?? 200
    return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => r.corpo }
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

let erro: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erro = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  expect(erro).not.toHaveBeenCalled()
  erro.mockRestore()
  vi.unstubAllGlobals()
  useCanaisStore.setState(estado_inicial_canais)
  reiniciar_fila()
})

function Local() {
  const l = useLocation()
  return <p data-testid="local">{l.pathname + l.search}</p>
}

// `canais_real: false` troca a tela Canais por um marcador (ela remove `?novo=1` da URL ao abrir o diálogo).
function montar(caminho: string, canais_real = true) {
  const router = createMemoryRouter(
    [
      { path: '/inicio', element: <Inicio /> },
      { path: '/canais', element: canais_real ? <Canais /> : <Local /> },
      { path: '/canais/:id', element: <Local /> },
      { path: '/projetos/:id', element: <Local /> },
      { path: '/fila', element: <Local /> },
    ],
    { initialEntries: [caminho] },
  )
  const r = render(<RouterProvider router={router} />)
  return { router, ...r }
}

function sem_vazamento(container: HTMLElement) {
  expect(container.textContent).not.toContain('title=')
  expect(container.textContent).not.toContain('data-testid=')
}

describe('tela Início', () => {
  it('vazio: sem canais mostra o estado vazio, e o botão leva à criação de canal', async () => {
    mockarApi({
      'GET /api/canais': { corpo: { canais: [] } },
      'GET /api/projetos': { corpo: { projetos: [] } },
      'GET /api/jobs': { corpo: { jobs: [] } },
    })
    const { router, container } = montar('/inicio', false)

    expect(await screen.findByTestId('inicio-vazio')).toBeInTheDocument()
    expect(screen.queryByTestId('card-canal-inicio')).toBeNull()
    const botao = screen.getByTestId('criar-primeiro-canal')
    expect(botao).toHaveTextContent('Criar primeiro canal')
    sem_vazamento(container)

    await userEvent.click(botao)
    await waitFor(() => expect(router.state.location.pathname).toBe('/canais'))
    expect(router.state.location.search).toBe('?novo=1')
  })

  it('/canais?novo=1 abre o diálogo de novo canal', async () => {
    mockarApi({ 'GET /api/canais': { corpo: { canais: [] } } })
    montar('/canais?novo=1')
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(document.querySelector('#canal-nome')).not.toBeNull()
  })

  it('mostra os canais com nome, nº de séries e link; "Ver todos" vai para /canais', async () => {
    mockarApi({
      'GET /api/canais': { corpo: { canais: [canal(), canal({ id: 'c2', nome: 'Kids', num_series: 1 })] } },
      'GET /api/projetos': { corpo: { projetos: [] } },
      'GET /api/jobs': { corpo: { jobs: [] } },
    })
    const { container } = montar('/inicio')

    const cards = await screen.findAllByTestId('card-canal-inicio')
    expect(cards).toHaveLength(2)
    expect(cards[0]).toHaveTextContent('Histórias da Fé')
    expect(cards[0]).toHaveTextContent('3 séries')
    expect(cards[0]).toHaveTextContent('HF')
    expect(cards[0]).toHaveAttribute('href', '/canais/c1')
    expect(cards[1]).toHaveTextContent('1 série')
    expect(screen.getByTestId('ver-todos-canais')).toHaveAttribute('href', '/canais')
    sem_vazamento(container)
  })

  it('séries recentes: até 6, da mais recente para a mais antiga, com o nome do canal', async () => {
    const projetos = [
      serie('a', 10),
      serie('b', 70),
      serie('c', 30),
      serie('d', 50, 'Kids'),
      serie('e', 20),
      serie('f', 60),
      serie('g', 40),
      serie('h', 5, null),
    ]
    mockarApi({
      'GET /api/canais': { corpo: { canais: [canal()] } },
      'GET /api/projetos': { corpo: { projetos } },
      'GET /api/jobs': { corpo: { jobs: [] } },
    })
    montar('/inicio')

    const itens = await screen.findAllByTestId('serie-recente')
    expect(itens).toHaveLength(6)
    expect(itens.map((i) => i.getAttribute('href'))).toEqual([
      '/projetos/b',
      '/projetos/f',
      '/projetos/d',
      '/projetos/g',
      '/projetos/c',
      '/projetos/e',
    ])
    expect(itens[0]).toHaveTextContent('Série b')
    expect(itens[0]).toHaveTextContent('Histórias da Fé')
    expect(itens[2]).toHaveTextContent('Kids')
  })

  it('Na fila: jobs executando e pendentes com rótulo, estado e progresso; link "Abrir fila"', async () => {
    mockarApi({
      'GET /api/canais': { corpo: { canais: [canal()] } },
      'GET /api/projetos': { corpo: { projetos: [] } },
      'GET /api/jobs': {
        corpo: {
          jobs: [
            job(),
            job({ id: 'j2', nome: 'render_imagem', status: 'pendente', progresso: 0 }),
            job({ id: 'j3', nome: 'exportar', status: 'concluido', progresso: 100 }),
          ],
        },
      },
    })
    const { container } = montar('/inicio')

    const itens = await screen.findAllByTestId('job-inicio')
    expect(itens).toHaveLength(2)
    expect(itens[0]).toHaveTextContent('Gerando roteiro')
    expect(itens[0]).toHaveTextContent('Executando')
    expect(itens[0]).toHaveTextContent('40%')
    expect(itens[1]).toHaveTextContent('Gerando imagem')
    expect(itens[1]).toHaveTextContent('Na fila')
    expect(container.textContent).not.toContain('Exportando vídeo')
    expect(screen.getByTestId('abrir-fila')).toHaveAttribute('href', '/fila')
  })

  it('sem jobs: "Nada na fila"', async () => {
    mockarApi({
      'GET /api/canais': { corpo: { canais: [canal()] } },
      'GET /api/projetos': { corpo: { projetos: [] } },
      'GET /api/jobs': { corpo: { jobs: [] } },
    })
    montar('/inicio')
    expect(await screen.findByText('Nada na fila')).toBeInTheDocument()
  })
})

describe('tela Canais', () => {
  it('mostra o card com o selo "Feito para crianças", o idioma e "N séries"', async () => {
    mockarApi({ 'GET /api/canais': { corpo: { canais: [canal({ feito_para_criancas: true, num_series: 3 })] } } })
    const { container } = montar('/canais')

    const card = await screen.findByTestId('card-canal')
    expect(card).toHaveTextContent('Histórias da Fé')
    expect(card).toHaveTextContent('Feito para crianças')
    expect(card).toHaveTextContent('3 séries')
    expect(card).toHaveTextContent('Português')
    expect(card).toHaveAttribute('href', '/canais/c1')
    // Sem logo: as iniciais aparecem sobre a cor principal (variável --cor-canal).
    expect(card).toHaveTextContent('HF')
    expect(card.querySelector('[class*="--cor-canal"]')).not.toBeNull()
    sem_vazamento(container)
  })

  it('estado vazio mostra "Criar primeiro canal"', async () => {
    mockarApi({ 'GET /api/canais': { corpo: { canais: [] } } })
    montar('/canais')
    expect(await screen.findByText('Criar primeiro canal')).toBeInTheDocument()
    expect(screen.queryByTestId('card-canal')).toBeNull()
  })

  it('erro ao carregar mostra a mensagem e "Tentar de novo"', async () => {
    mockarApi({ 'GET /api/canais': { status: 500, corpo: { erro: 'falhou' } } })
    montar('/canais')
    expect(await screen.findByText('Tentar de novo')).toBeInTheDocument()
  })

  it('Criar canal pela tela: envia os campos e abre o canal novo', async () => {
    const fetchMock = mockarApi({
      'GET /api/canais': { corpo: { canais: [] } },
      'POST /api/canais': {
        status: 201,
        corpo: { canal: canal({ id: 'k9', nome: 'Gangoy Kids', feito_para_criancas: true }) },
      },
    })
    const { router } = montar('/canais')

    await userEvent.click(await screen.findByRole('button', { name: /Novo canal/ }))
    const dialogo = await screen.findByRole('dialog')
    const criar = within(dialogo).getByRole('button', { name: /Criar canal/ })
    expect(criar).toBeDisabled()

    await userEvent.type(within(dialogo).getByLabelText('Nome'), 'Gangoy Kids')
    await userEvent.click(within(dialogo).getByRole('switch'))
    expect(criar).toBeEnabled()

    await userEvent.click(criar)
    await waitFor(() => expect(router.state.location.pathname).toBe('/canais/k9'))

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST') as unknown as [string, { body: string }]
    expect(post).toBeDefined()
    expect(JSON.parse(post[1].body)).toMatchObject({ nome: 'Gangoy Kids', feito_para_criancas: true, idioma: 'pt' })
  })

  it('erro da API (409) aparece dentro do diálogo', async () => {
    mockarApi({
      'GET /api/canais': { corpo: { canais: [] } },
      'POST /api/canais': { status: 409, corpo: { erro: 'Já existe um canal com esse nome.' } },
    })
    const { router } = montar('/canais')

    await userEvent.click(await screen.findByRole('button', { name: /Criar primeiro canal/ }))
    const dialogo = await screen.findByRole('dialog')
    await userEvent.type(within(dialogo).getByLabelText('Nome'), 'Repetido')
    await userEvent.click(within(dialogo).getByRole('button', { name: /Criar canal/ }))

    expect(await within(dialogo).findByText('Já existe um canal com esse nome.')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/canais')
  })
})
