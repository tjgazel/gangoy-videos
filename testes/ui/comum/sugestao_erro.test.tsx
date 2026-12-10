// modelo-padrao · 5.3 · SugestaoErro: texto da sugestão e, só para a sugestão "sem modelo de IA", o link para Sistema.
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { SUGESTAO_SEM_MODELO_IA } from '@compartilhado/contratos/modelo_ia'
import { SugestaoErro } from '@/componentes/comum/sugestao_erro'

function montar(sugestao: string) {
  const roteador = createMemoryRouter([{ path: '/', element: <p><SugestaoErro sugestao={sugestao} /></p> }])
  return render(<RouterProvider router={roteador} />)
}

describe('SugestaoErro', () => {
  it('com a sugestão de D8 mostra o texto e o link "Abrir Sistema" para /sistema', () => {
    montar(SUGESTAO_SEM_MODELO_IA)
    expect(screen.getByText(SUGESTAO_SEM_MODELO_IA, { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Abrir Sistema' })).toHaveAttribute('href', '/sistema')
  })

  it('com outra sugestão mostra só o texto, sem link', () => {
    montar('Tente outra GPU')
    expect(screen.getByText('Tente outra GPU')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
