import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

// Teste de fumaça do projeto 'web' (React + RTL + jest-dom + user-event).
function Contador() {
  const [texto, setTexto] = useState('antes')
  return (
    <div>
      <p>{texto}</p>
      <button type="button" onClick={() => setTexto('depois')}>
        Trocar
      </button>
    </div>
  )
}

describe('fumaça do renderer React', () => {
  it('monta o componente e troca o texto com um clique', async () => {
    const usuario = userEvent.setup()
    render(<Contador />)
    expect(screen.getByText('antes')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Trocar' }))
    expect(screen.getByText('depois')).toBeInTheDocument()
    expect(screen.queryByText('antes')).not.toBeInTheDocument()
  })
})
