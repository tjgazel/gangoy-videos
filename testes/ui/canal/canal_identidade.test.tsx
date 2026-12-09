// frontend-react 4.2 · porte de testes/ui/canal_identidade.test.ts: cabeçalho do canal com a marca, abas na URL,
// aba Visão geral e aba Identidade (salvar marca, prévia ao vivo e envio de logo), com `fetch` simulado.
// As abas Séries e Referências são de outra tarefa: aqui só se confere que o layout as escolhe (elas leem o canal da rota/store).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'

vi.mock('@/telas/canal/series', () => ({
  default: () => <div data-testid="aba-series">series</div>,
}))
vi.mock('@/telas/canal/referencias_canal', () => ({
  default: () => <div data-testid="aba-referencias">referencias</div>,
}))

import LayoutCanal from '@/telas/canal/layout_canal'
import { ABAS_CANAL } from '@/router'
import { estado_inicial_canais, useCanaisStore } from '@/stores/canais'

const marca = { cor_principal: '#7C5CFF', cor_destaque: '#F5B700', fonte_titulos: 'Inter', logo: null }
const canal = (extra: Record<string, unknown> = {}) => ({
  id: 'c1',
  nome: 'Histórias da Fé',
  publico: 'Adultos',
  feito_para_criancas: true,
  idioma: 'pt',
  marca,
  criado_em: 1,
  atualizado_em: 2,
  referencias: [],
  ...extra,
})

type Corpo = { status?: number; corpo: unknown }
type Chamada = [string, { method?: string; body?: unknown } | undefined]

// `fetch` falso que responde por método + caminho e guarda as chamadas.
function mockar_api(rotas: Record<string, Corpo | ((init?: { body?: unknown }) => Corpo)>) {
  const fetch_mock = vi.fn(async (url: string, init?: { method?: string; body?: unknown }) => {
    const caminho = new URL(url).pathname
    const r = rotas[`${init?.method ?? 'GET'} ${caminho}`]
    const resp = typeof r === 'function' ? r(init) : (r ?? { status: 404, corpo: { erro: 'Canal não encontrado.' } })
    const status = resp.status ?? 200
    return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => resp.corpo }
  })
  vi.stubGlobal('fetch', fetch_mock)
  return fetch_mock
}

let erros: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  useCanaisStore.setState(estado_inicial_canais)
  erros = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  // Fumaça: nada de console.error (act, chave repetida, prop desconhecida...).
  expect(erros).not.toHaveBeenCalled()
  erros.mockRestore()
})

function Local() {
  return <p data-testid="local">{useLocation().pathname}</p>
}

// Uma rota por aba (como o router real) mais as de destino dos links.
function montar_tela(caminho: string) {
  const roteador = createMemoryRouter(
    [
      { path: '/canais', element: <p>lista</p> },
      { path: '/canais/:id/series/nova', element: <p>wizard</p> },
      ...ABAS_CANAL.map((aba) => ({ path: `/canais/:id/${aba}`, element: <><LayoutCanal /><Local /></> })),
      { path: '/projetos/:id', element: <p>projeto</p> },
    ],
    { initialEntries: [caminho] },
  )
  render(<RouterProvider router={roteador} />)
  return roteador
}

const API_CANAL = { 'GET /api/canais/c1': { corpo: { canal: canal() } } }

describe('tela Canal', () => {
  it('cabeçalho com nome, idioma e selo infantil; a aba da URL fica selecionada', async () => {
    mockar_api(API_CANAL)
    montar_tela('/canais/c1/identidade')

    const cab = await screen.findByTestId('cabecalho-canal')
    expect(cab).toHaveTextContent('Histórias da Fé')
    expect(cab).toHaveTextContent('Português')
    expect(cab).toHaveTextContent('Feito para crianças')
    expect(screen.getByTestId('nome-canal')).toHaveStyle({ fontFamily: "'Inter Variable', 'Inter', ui-sans-serif, system-ui, sans-serif" })
    expect(screen.getByRole('tablist', { name: 'Seções do canal' })).toHaveClass('overflow-x-auto', 'overflow-y-hidden')

    const selecionada = screen.getByRole('tab', { selected: true })
    expect(selecionada).toHaveTextContent('Identidade')
    expect(screen.getByTestId('aba-identidade')).toBeInTheDocument()
    // Fumaça: nenhum texto vazando atributos.
    expect(document.body.textContent).not.toMatch(/title=|data-testid=/)
  })

  it('clicar em "Séries" muda a rota para /canais/c1/series e mostra a aba de séries', async () => {
    mockar_api(API_CANAL)
    montar_tela('/canais/c1/identidade')
    await screen.findByTestId('aba-identidade')

    await userEvent.click(screen.getByRole('tab', { name: 'Séries' }))

    await waitFor(() => expect(screen.getByTestId('local')).toHaveTextContent('/canais/c1/series'))
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Séries')
    expect(await screen.findByTestId('aba-series')).toBeInTheDocument()
  })

  it('trocar de canal com a resposta do anterior chegando por último não prende o layout', async () => {
    let liberar_x: () => void = () => {}
    const trava = new Promise<void>((r) => (liberar_x = r))
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const caminho = new URL(url).pathname
      if (caminho === '/api/canais/x') await trava
      const id = caminho.split('/').at(-1)
      return { ok: true, status: 200, statusText: '', json: async () => ({ canal: canal({ id, nome: `Canal ${id}` }) }) }
    }))
    const roteador = montar_tela('/canais/x/visao-geral')
    await roteador.navigate('/canais/y/visao-geral')
    expect(await screen.findByTestId('cabecalho-canal')).toHaveTextContent('Canal y')
    liberar_x()
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.getByTestId('cabecalho-canal')).toHaveTextContent('Canal y')
    expect(screen.queryByText('Canal não encontrado')).not.toBeInTheDocument()
  })

  it('aba Referências aparece dentro do layout', async () => {
    mockar_api(API_CANAL)
    montar_tela('/canais/c1/referencias')
    expect(await screen.findByTestId('aba-referencias')).toBeInTheDocument()
  })

  it('Salvar identidade: troca cor e fonte, o PUT recebe a marca nova e a prévia e o cabeçalho usam as duas', async () => {
    const user = userEvent.setup()
    const fetch_mock = mockar_api({
      ...API_CANAL,
      'PUT /api/canais/c1': (init) => {
        const dados = JSON.parse(String(init?.body)) as { marca: Record<string, string> }
        return { corpo: { canal: { ...canal(), marca: { ...marca, ...dados.marca } } } }
      },
    })
    montar_tela('/canais/c1/identidade')
    await screen.findByTestId('aba-identidade')

    const salvar = () => screen.getByRole('button', { name: 'Salvar' })
    expect(salvar()).toBeDisabled()

    fireEvent.input(document.querySelector('#identidade-cor-principal')!, { target: { value: '#c0392b' } })
    await user.click(document.querySelector('#identidade-fonte')!)
    await user.click(await screen.findByRole('option', { name: 'Cinzel' }))
    expect(salvar()).toBeEnabled()

    // Prévia ao vivo, antes de salvar.
    expect(screen.getByTestId('previa-nome').getAttribute('style') ?? '').toContain('Cinzel')
    expect(screen.getByTestId('previa-faixa').getAttribute('style') ?? '').toMatch(/#c0392b|rgb\(192, 57, 43\)/i)

    await user.click(salvar())

    await waitFor(() => expect(screen.getByText('Identidade salva')).toBeInTheDocument())
    const put = (fetch_mock.mock.calls as unknown as Chamada[]).find(([u, i]) => i?.method === 'PUT' && u.endsWith('/api/canais/c1'))
    expect(put).toBeDefined()
    expect(JSON.parse(String(put![1]!.body))).toMatchObject({
      nome: 'Histórias da Fé',
      publico: 'Adultos',
      idioma: 'pt',
      feito_para_criancas: true,
      marca: { cor_principal: '#C0392B', cor_destaque: '#F5B700', fonte_titulos: 'Cinzel' },
    })

    // O cabeçalho do canal passa a usar a cor e a fonte salvas.
    expect(screen.getByTestId('nome-canal').getAttribute('style') ?? '').toContain('Cinzel')
    expect(screen.getByTestId('faixa-canal').getAttribute('style') ?? '').toMatch(/#c0392b|rgb\(192, 57, 43\)/i)
    expect(salvar()).toBeDisabled()
  })

  it('campo hex só aplica a cor quando forma um #RRGGBB válido', async () => {
    mockar_api(API_CANAL)
    montar_tela('/canais/c1/identidade')
    await screen.findByTestId('aba-identidade')

    const hex = screen.getByLabelText('Cor principal em hex')
    fireEvent.change(hex, { target: { value: '#12' } })
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled()
    fireEvent.change(hex, { target: { value: '#112233' } })
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled()
    expect(screen.getByTestId('previa-faixa').getAttribute('style') ?? '').toMatch(/#112233|rgb\(17, 34, 51\)/i)
  })

  it('enviar logo chama PUT /api/canais/c1/logo com o arquivo e mostra a prévia', async () => {
    const fetch_mock = mockar_api({
      ...API_CANAL,
      'PUT /api/canais/c1/logo': { corpo: { canal: canal({ marca: { ...marca, logo: 'canais/c1/logo.png' }, atualizado_em: 9 }) } },
    })
    montar_tela('/canais/c1/identidade')
    await screen.findByTestId('aba-identidade')

    const arquivo = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'logo.png', { type: 'image/png' })
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(input.getAttribute('accept')).toContain('image/png')
    await userEvent.upload(input, arquivo)

    await waitFor(() => expect(screen.getByTestId('previa-logo').getAttribute('src')).toContain('/api/canais/c1/logo'))
    const put = (fetch_mock.mock.calls as unknown as Chamada[]).find(([u, i]) => i?.method === 'PUT' && u.endsWith('/logo'))
    expect(put).toBeDefined()
    expect(put![1]!.body).toBe(arquivo)
  })

  it('erro ao enviar o logo aparece perto do botão', async () => {
    mockar_api({
      ...API_CANAL,
      'PUT /api/canais/c1/logo': { status: 400, corpo: { erro: 'Logo precisa ser PNG, JPEG ou WebP.' } },
    })
    montar_tela('/canais/c1/identidade')
    await screen.findByTestId('aba-identidade')
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    await userEvent.upload(input, new File(['x'], 'a.gif', { type: 'image/gif' }), { applyAccept: false })
    expect(await screen.findByTestId('erro-logo')).toHaveTextContent('PNG, JPEG ou WebP')
  })

  it('Visão geral: números e séries recentes com link para o projeto', async () => {
    const agora = Date.now()
    const serie = (id: string, titulo: string, t: number) => ({ id, titulo, criado_em: t, atualizado_em: t })
    mockar_api({
      ...API_CANAL,
      'GET /api/canais/c1/series': {
        corpo: { series: [serie('p1', 'Gênesis', agora - 3_600_000), serie('p2', 'Êxodo', agora - 86_400_000 * 2)] },
      },
    })
    montar_tela('/canais/c1/visao-geral')

    await waitFor(() => expect(screen.getByTestId('num-series')).toHaveTextContent('2'))
    const links = screen.getAllByTestId('serie-recente')
    expect(links).toHaveLength(2)
    expect(links[0]).toHaveAttribute('href', '/projetos/p1')
    expect(links[0]).toHaveTextContent('Gênesis')
  })

  it('Visão geral vazia oferece "Criar primeira série"', async () => {
    mockar_api({ ...API_CANAL, 'GET /api/canais/c1/series': { corpo: { series: [] } } })
    const roteador = montar_tela('/canais/c1/visao-geral')
    await userEvent.click(await screen.findByRole('link', { name: /Criar primeira série/ }))
    await waitFor(() => expect(roteador.state.location.pathname).toBe('/canais/c1/series/nova'))
  })

  it('Visão geral com erro mostra alerta e tenta de novo', async () => {
    let chamadas = 0
    mockar_api({
      ...API_CANAL,
      'GET /api/canais/c1/series': () => (++chamadas === 1 ? { status: 500, corpo: { erro: 'Falhou ao listar.' } } : { corpo: { series: [] } }),
    })
    montar_tela('/canais/c1/visao-geral')
    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('Falhou ao listar.')
    await userEvent.click(within(alerta).getByRole('button', { name: /Tentar de novo/ }))
    expect(await screen.findByText('Nenhuma série ainda')).toBeInTheDocument()
  })

  it('canal inexistente mostra "Canal não encontrado" e link para Canais', async () => {
    mockar_api({})
    montar_tela('/canais/zz/visao-geral')
    expect(await screen.findByText('Canal não encontrado')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Voltar para Canais/ })).toHaveAttribute('href', '/canais')
  })
})
