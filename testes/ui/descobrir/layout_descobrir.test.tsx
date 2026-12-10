// Tarefa 6.2 (estudo-referencias "Tela Referências"): abas Radar e Biblioteca da tela Descobrir.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import LayoutDescobrir from '@/telas/descobrir/layout_descobrir'

function montar(caminho: string) {
  const roteador = createMemoryRouter(
    [
      {
        path: '/descobrir',
        element: <LayoutDescobrir />,
        children: [
          { path: 'radar', element: <p>conteudo-radar</p> },
          { path: 'biblioteca', element: <p>conteudo-biblioteca</p> },
        ],
      },
    ],
    { initialEntries: [caminho] },
  )
  render(<RouterProvider router={roteador} />)
  return roteador
}

describe('layout_descobrir', () => {
  it('mostra as abas Radar e Biblioteca, com a do caminho marcada', () => {
    montar('/descobrir/radar')
    const abas = screen.getByRole('tablist', { name: 'Seções de Descobrir' })
    expect(within(abas).getByRole('tab', { name: 'Radar' })).toHaveAttribute('aria-selected', 'true')
    expect(within(abas).getByRole('tab', { name: 'Biblioteca' })).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByText('conteudo-radar')).toBeInTheDocument()
  })

  it('a aba Biblioteca leva a /descobrir/biblioteca e mostra o conteúdo dela', async () => {
    const usuario = userEvent.setup()
    const roteador = montar('/descobrir/radar')
    await usuario.click(screen.getByRole('tab', { name: 'Biblioteca' }))
    await waitFor(() => expect(roteador.state.location.pathname).toBe('/descobrir/biblioteca'))
    expect(screen.getByRole('tab', { name: 'Biblioteca' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('conteudo-biblioteca')).toBeInTheDocument()
  })
})
