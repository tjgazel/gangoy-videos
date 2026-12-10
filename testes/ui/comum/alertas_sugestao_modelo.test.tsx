// modelo-padrao · 5.4 · Alertas de geração do plano e das referências: a sugestão de "sem modelo de IA" ganha o link.
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { SUGESTAO_SEM_MODELO_IA } from '@compartilhado/contratos/modelo_ia'
import { AlertaGeracao } from '@/componentes/serie/plano/alerta_geracao'
import { AlertaErroReferencia } from '@/componentes/referencias/alerta_erro_referencia'

describe('alertas com a sugestão de sem modelo de IA', () => {
  it('AlertaGeracao: sugestão de D8 tem link para /sistema; outra não', () => {
    const { rerender } = render(
      <MemoryRouter><AlertaGeracao erro={{ mensagem: 'x', sugestao: SUGESTAO_SEM_MODELO_IA }} /></MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Abrir Sistema' })).toHaveAttribute('href', '/sistema')
    rerender(<MemoryRouter><AlertaGeracao erro={{ mensagem: 'x', sugestao: 'Tente de novo' }} /></MemoryRouter>)
    expect(screen.getByText('Tente de novo')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('AlertaErroReferencia: sugestão de D8 tem link para /sistema; outra não', () => {
    const { rerender } = render(
      <MemoryRouter>
        <AlertaErroReferencia erro={{ mensagem: 'x', sugestao: SUGESTAO_SEM_MODELO_IA }} on_fechar={vi.fn()} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Abrir Sistema' })).toHaveAttribute('href', '/sistema')
    rerender(
      <MemoryRouter><AlertaErroReferencia erro={{ mensagem: 'x', sugestao: 'Tente de novo' }} on_fechar={vi.fn()} /></MemoryRouter>,
    )
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
