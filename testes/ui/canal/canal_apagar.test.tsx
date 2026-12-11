// apagar-serie · 4.1 · "Apagar canal" na aba Identidade: bloqueado com séries, confirmação sem elas.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'

import Identidade from '@/telas/canal/identidade'
import { estado_inicial_canais, useCanaisStore } from '@/stores/canais'

const marca = { cor_principal: '#7C5CFF', cor_destaque: '#F5B700', fonte_titulos: 'Inter', logo: null }
const canal = {
  id: 'c1', nome: 'Histórias da Fé', publico: 'Adultos', feito_para_criancas: false, idioma: 'pt',
  marca, criado_em: 1, atualizado_em: 2, referencias: [],
} as never

function mockar_api(num_series: number) {
  const fetch_mock = vi.fn(async (url: string, init?: { method?: string }) => {
    const caminho = new URL(url).pathname
    const metodo = init?.method ?? 'GET'
    let corpo: unknown = {}
    if (metodo === 'GET' && caminho === '/api/canais/c1/series') {
      corpo = { series: Array.from({ length: num_series }, (_, i) => ({ id: `s${i}`, titulo: `Série ${i}` })) }
    }
    return { ok: true, status: 200, statusText: '', json: async () => corpo }
  })
  vi.stubGlobal('fetch', fetch_mock)
  return fetch_mock
}

function Local() {
  return <p data-testid="local">{useLocation().pathname}</p>
}

function montar() {
  const roteador = createMemoryRouter(
    [
      { path: '/canais', element: <><p>lista</p><Local /></> },
      { path: '/canais/:id/identidade', element: <><Identidade canal={canal} /><Local /></> },
      { path: '/canais/:id/series', element: <><p>series</p><Local /></> },
    ],
    { initialEntries: ['/canais/c1/identidade'] },
  )
  render(<RouterProvider router={roteador} />)
}

let erros: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  useCanaisStore.setState(estado_inicial_canais)
  erros = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  expect(erros).not.toHaveBeenCalled()
  erros.mockRestore()
})

describe('Apagar canal na aba Identidade', () => {
  it('com 1 série o aviso fica no singular', async () => {
    mockar_api(1)
    montar()

    const aviso = await screen.findByTestId('aviso-apagar-canal')
    expect(aviso).toHaveTextContent('Apague a série do canal antes.')
  })

  it('com 2 séries o botão fica desabilitado, com o aviso e o link para as Séries', async () => {
    mockar_api(2)
    montar()

    const aviso = await screen.findByTestId('aviso-apagar-canal')
    expect(aviso).toHaveTextContent('Apague as 2 séries do canal antes.')
    expect(screen.getByRole('button', { name: 'Apagar canal' })).toBeDisabled()
    expect(screen.getByRole('link', { name: 'Ir para Séries' })).toHaveAttribute('href', '/canais/c1/series')
  })

  it('sem séries, confirmar chama a exclusão do canal e vai para /canais', async () => {
    const fetch_mock = mockar_api(0)
    montar()

    const botao = await screen.findByRole('button', { name: 'Apagar canal' })
    await waitFor(() => expect(botao).toBeEnabled())
    expect(screen.queryByTestId('aviso-apagar-canal')).not.toBeInTheDocument()
    await userEvent.click(botao)

    const dialogo = await screen.findByRole('dialog')
    expect(dialogo).toHaveTextContent('O logo e os vínculos com referências saem')
    expect(dialogo).toHaveTextContent('Não há como desfazer')
    await userEvent.click(screen.getByTestId('confirmar-apagar-canal'))

    await waitFor(() => expect(screen.getByTestId('local')).toHaveTextContent(/^\/canais$/))
    const del = (fetch_mock.mock.calls as unknown as [string, { method?: string }][]).find(([, i]) => i?.method === 'DELETE')
    expect(del?.[0]).toMatch(/\/api\/canais\/c1$/)
  })

  it('cancelar não apaga o canal', async () => {
    const fetch_mock = mockar_api(0)
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar canal' }))
    await userEvent.click(await screen.findByTestId('cancelar-apagar-canal'))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect((fetch_mock.mock.calls as unknown as [string, { method?: string }][]).some(([, i]) => i?.method === 'DELETE')).toBe(false)
  })
})
