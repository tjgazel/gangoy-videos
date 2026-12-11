// apagar-serie · 3.2 · Seção "Apagar série" da aba Configurações: confirmação com o que some e o que fica.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ resumo_exclusao: vi.fn(), excluir_projeto: vi.fn() }))
vi.mock('@/api', async (original) => ({ ...(await original<typeof import('@/api')>()), ...api }))

import { ErroApi } from '@/api'
import { SecaoApagarSerie } from '@/componentes/serie/configuracoes/secao_apagar_serie'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'

const resumo = { titulo: 'Lenda do Rio', canal_id: 'c1', episodios: 3, audios: 12, vozes_sem_dono: ['Ana', 'Rui'], jobs_ativos: 2 }

function Local() {
  return <p data-testid="local">{useLocation().pathname}</p>
}

function montar() {
  const router = createMemoryRouter(
    [
      { path: '/projetos/:id/*', element: <><SecaoApagarSerie projeto_id="p1" /><Local /></> },
      { path: '/canais/:id/visao-geral', element: <Local /> },
    ],
    { initialEntries: ['/projetos/p1/configuracoes'] },
  )
  return render(<RouterProvider router={router} />)
}

let erro: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erro = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.clearAllMocks()
  reiniciar_projeto_atual()
  useProjetoAtualStore.setState({ id: 'p1' })
  api.resumo_exclusao.mockResolvedValue(resumo)
  api.excluir_projeto.mockResolvedValue({ ok: true, jobs_cancelados: 2, vozes_sem_dono: ['Ana', 'Rui'] })
})
afterEach(() => {
  expect(erro).not.toHaveBeenCalled()
  erro.mockRestore()
})

describe('SecaoApagarSerie', () => {
  it('a confirmação mostra episódios, áudios, as vozes que ficam, os jobs e o aviso de que não há como desfazer', async () => {
    montar()
    await userEvent.click(screen.getByRole('button', { name: 'Apagar série' }))

    const dialogo = await screen.findByRole('dialog')
    expect(api.resumo_exclusao).toHaveBeenCalledWith('p1')
    const t = dialogo.textContent ?? ''
    expect(within(dialogo).getByText('Apagar a série "Lenda do Rio"?')).toBeInTheDocument()
    expect(t).toContain('3 episódios')
    expect(t).toContain('12 áudios')
    expect(t).toContain('As vozes ficam')
    expect(t).toContain('Ana')
    expect(t).toContain('Rui')
    expect(t).toContain('2 jobs ativos serão cancelados')
    expect(t).toContain('Não há como desfazer')
    expect(api.excluir_projeto).not.toHaveBeenCalled()
  })

  it('confirmar chama a API, reinicia a série atual e vai para a visão geral do canal', async () => {
    montar()
    await userEvent.click(screen.getByRole('button', { name: 'Apagar série' }))
    await userEvent.click(await screen.findByTestId('confirmar-apagar-serie'))

    await waitFor(() => expect(screen.getByTestId('local')).toHaveTextContent('/canais/c1/visao-geral'))
    expect(api.excluir_projeto).toHaveBeenCalledWith('p1')
    expect(useProjetoAtualStore.getState().id).toBeNull()
  })

  it('cancelar não chama a API de exclusão e a aba continua aberta', async () => {
    montar()
    await userEvent.click(screen.getByRole('button', { name: 'Apagar série' }))
    await userEvent.click(await screen.findByTestId('cancelar-apagar-serie'))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.excluir_projeto).not.toHaveBeenCalled()
    expect(screen.getByTestId('local')).toHaveTextContent('/projetos/p1/configuracoes')
  })

  it('erro 409 aparece na seção, sem sair da tela', async () => {
    api.excluir_projeto.mockRejectedValue(new ErroApi('Um job da série não parou.', undefined, 'Espere ou cancele o job na Fila.'))
    montar()
    await userEvent.click(screen.getByRole('button', { name: 'Apagar série' }))
    await userEvent.click(await screen.findByTestId('confirmar-apagar-serie'))

    const alerta = await screen.findByTestId('erro-apagar-serie')
    expect(alerta).toHaveTextContent('Um job da série não parou.')
    expect(alerta).toHaveTextContent('Espere ou cancele o job na Fila.')
    expect(screen.getByTestId('local')).toHaveTextContent('/projetos/p1/configuracoes')
    expect(useProjetoAtualStore.getState().id).toBe('p1')
  })
})
