// estudio-base · 3.4 · barra lateral (spec shell-workspace — "Rail de navegação"), portada para React (frontend-react 3.3).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'

const api = vi.hoisted(() => ({
  obter_tema: vi.fn(async () => 'escuro'),
  definir_tema: vi.fn(async () => {}),
}))
vi.mock('@/api', () => api)

import { BarraLateral } from '@/componentes/barra_lateral'
import { estado_inicial_tema, useTemaStore } from '@/stores/tema'

const caminhos = ['/', '/inicio', '/canais', '/descobrir', '/formatos', '/fila', '/modelos', '/sistema', '/configuracoes', '/projetos/:id/plano']
const CHAVE = 'gangoy.barra_lateral.aberta'

async function montar_em(caminho: string) {
  const roteador = createMemoryRouter(
    caminhos.map((path) => ({ path, element: <BarraLateral /> })),
    { initialEntries: [caminho] },
  )
  const resultado = render(<RouterProvider router={roteador} />)
  await screen.findByTestId('barra-lateral')
  return { roteador, ...resultado }
}

const item = (id: string) => screen.getByTestId(`barra-${id}`)

beforeEach(() => {
  localStorage.clear()
  document.documentElement.classList.remove('claro')
  useTemaStore.setState(estado_inicial_tema)
})
afterEach(() => vi.clearAllMocks())

describe('barra_lateral', () => {
  it('Destinos do rail: em /canais mostra os 7 destinos com Canais ativo e o rodapé', async () => {
    await montar_em('/canais')
    const destinos: [string, string, string][] = [
      ['inicio', 'Início', '/inicio'],
      ['canais', 'Canais', '/canais'],
      ['descobrir', 'Descobrir', '/descobrir'],
      ['formatos', 'Formatos', '/formatos'],
      ['fila', 'Fila e GPU', '/fila'],
      ['modelos', 'Modelos', '/modelos'],
      ['sistema', 'Sistema', '/sistema'],
    ]
    for (const [id, rotulo, caminho] of destinos) {
      expect(item(id)).toHaveTextContent(rotulo)
      expect(item(id)).toHaveAttribute('href', caminho)
    }
    expect(item('canais')).toHaveAttribute('aria-current', 'page')
    expect(item('canais')).toHaveAttribute('data-active', 'true')
    for (const id of ['inicio', 'descobrir', 'formatos', 'fila', 'modelos', 'sistema', 'configuracoes']) {
      expect(item(id)).not.toHaveAttribute('aria-current')
    }
    const rodape = document.querySelector('[data-sidebar="footer"]') as HTMLElement
    expect(within(rodape).getByTestId('barra-configuracoes')).toHaveAttribute('href', '/configuracoes')
    expect(within(rodape).getByTestId('alternar-tema')).toHaveAttribute('aria-label')
    expect(screen.getByTestId('barra-lateral')).toHaveTextContent('Gangoy Vídeos')
    // Marca do site: o símbolo faz o G, "angoy" em pixels (máscara na cor do tema) e "Vídeos".
    expect(screen.getByTestId('marca-simbolo').getAttribute('src')).toMatch(/simbolo\.svg|^data:image\/svg/)
    expect(screen.getByTestId('marca-angoy')).toHaveAttribute('aria-hidden', 'true')
  })

  it('Série marca Canais: em /projetos/abc/plano o item Canais fica ativo', async () => {
    await montar_em('/projetos/abc/plano')
    expect(item('canais')).toHaveAttribute('aria-current', 'page')
    expect(item('inicio')).not.toHaveAttribute('aria-current')
  })

  it('Formatos ativo: em /formatos o item fica ativo, logo depois de Descobrir', async () => {
    await montar_em('/formatos')
    expect(item('formatos')).toHaveAttribute('aria-current', 'page')
    expect(item('descobrir')).not.toHaveAttribute('aria-current')
    const ordem = Array.from(document.querySelectorAll('[data-testid^="barra-"]')).map((e) => e.getAttribute('data-testid'))
    expect(ordem.indexOf('barra-formatos')).toBe(ordem.indexOf('barra-descobrir') + 1)
  })

  it('rota raiz / não marca nenhum destino', async () => {
    await montar_em('/')
    for (const id of ['inicio', 'canais', 'descobrir', 'formatos', 'fila', 'modelos', 'sistema', 'configuracoes']) {
      expect(item(id)).not.toHaveAttribute('aria-current')
    }
  })

  it('mapa de rotas: fila marca Fila e GPU e configuracoes marca Configurações', async () => {
    const { roteador } = await montar_em('/fila')
    expect(item('fila')).toHaveAttribute('aria-current', 'page')
    await roteador.navigate('/configuracoes')
    await waitFor(() => expect(item('configuracoes')).toHaveAttribute('aria-current', 'page'))
    expect(item('fila')).not.toHaveAttribute('aria-current')
  })

  it('alternar o tema chama a store e põe/tira a classe claro no <html>', async () => {
    const usuario = userEvent.setup()
    await montar_em('/inicio')
    const html = document.documentElement

    await usuario.click(screen.getByTestId('alternar-tema'))
    await waitFor(() => expect(html.classList.contains('claro')).toBe(true))
    expect(api.definir_tema).toHaveBeenCalledWith('claro')
    expect(useTemaStore.getState().atual).toBe('claro')
    expect(screen.getByTestId('alternar-tema')).toHaveAttribute('aria-label', 'Usar tema escuro')

    await usuario.click(screen.getByTestId('alternar-tema'))
    await waitFor(() => expect(html.classList.contains('claro')).toBe(false))
    expect(api.definir_tema).toHaveBeenLastCalledWith('escuro')
    expect(screen.getByTestId('alternar-tema')).toHaveAttribute('aria-label', 'Usar tema claro')
  })

  it('recolher e abrir salva a preferência no localStorage e a restaura ao montar', async () => {
    const usuario = userEvent.setup()
    const primeira = await montar_em('/inicio')
    const sidebar = () => document.querySelector('[data-slot="sidebar"]') as HTMLElement
    expect(sidebar()).toHaveAttribute('data-state', 'expanded')

    await usuario.click(screen.getByTestId('recolher-barra'))
    expect(localStorage.getItem(CHAVE)).toBe('false')
    expect(sidebar()).toHaveAttribute('data-state', 'collapsed')
    primeira.unmount()

    await montar_em('/inicio')
    expect(sidebar()).toHaveAttribute('data-state', 'collapsed')
    await usuario.click(screen.getByTestId('recolher-barra'))
    expect(localStorage.getItem(CHAVE)).toBe('true')
  })
})
