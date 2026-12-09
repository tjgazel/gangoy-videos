import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { cn } from '@/lib/utils'

// frontend-react · 2.1 · kit base do shadcn/ui (React), casos de kit_base.
describe('cn', () => {
  it('junta classes e resolve conflitos do Tailwind', () => {
    expect(cn('px-2 py-1', false && 'hidden', 'px-4')).toBe('py-1 px-4')
  })
})

describe('kit base do estúdio (React)', () => {
  it('Button com variant outline e size sm renderiza <button> com as classes da variante', () => {
    render(
      <Button variant="outline" size="sm">
        Salvar
      </Button>,
    )
    const b = screen.getByRole('button', { name: 'Salvar' })
    expect(b.tagName).toBe('BUTTON')
    expect(b.className).toContain('border')
    expect(b.className).toContain('bg-background')
    expect(b.className).not.toMatch(/(^|\s)bg-primary(\s|$)/)
    expect(b).toHaveAttribute('data-variant', 'outline')
  })

  it('Button com asChild repassa as classes para o <a> filho', () => {
    render(
      <Button asChild>
        <a href="#canais">Canais</a>
      </Button>,
    )
    const a = screen.getByRole('link', { name: 'Canais' })
    expect(a).toHaveAttribute('href', '#canais')
    expect(a.className).toContain('bg-primary')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('Card monta header, título e conteúdo com os data-slot', () => {
    const { container } = render(
      <Card>
        <CardHeader>
          <CardTitle>Canal</CardTitle>
        </CardHeader>
        <CardContent>Conteúdo</CardContent>
      </Card>,
    )
    const card = container.firstElementChild!
    expect(card).toHaveAttribute('data-slot', 'card')
    expect(card.className).toContain('bg-card')
    expect(container.querySelector('[data-slot="card-title"]')).toHaveTextContent('Canal')
    expect(container.querySelector('[data-slot="card-content"]')).toHaveTextContent('Conteúdo')
  })

  it('Badge renderiza com a variante padrão e aceita secondary', () => {
    render(
      <>
        <Badge>novo</Badge>
        <Badge variant="secondary">x</Badge>
      </>,
    )
    expect(screen.getByText('novo').className).toContain('bg-primary')
    expect(screen.getByText('x').className).toContain('bg-secondary')
  })

  it('Input e Textarea controlados; Label aponta para o campo', async () => {
    function Form() {
      const [nome, setNome] = useState('Gangoy')
      const [texto, setTexto] = useState('')
      return (
        <div>
          <Label htmlFor="nome">Nome</Label>
          <Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} />
          <Textarea aria-label="roteiro" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <output data-testid="saida">{nome}|{texto}</output>
        </div>
      )
    }
    const user = userEvent.setup()
    render(<Form />)
    expect(screen.getByText('Nome')).toHaveAttribute('for', 'nome')
    const input = screen.getByLabelText('Nome')
    expect(input).toHaveValue('Gangoy')
    await user.clear(input)
    await user.type(input, 'Estúdio')
    const area = screen.getByLabelText('roteiro')
    expect(area).toHaveAttribute('data-slot', 'textarea')
    await user.type(area, 'Roteiro')
    expect(screen.getByTestId('saida')).toHaveTextContent('Estúdio|Roteiro')
  })

  it('Alert mostra título e descrição com role alert', () => {
    render(
      <Alert variant="destructive">
        <AlertTitle>Falhou</AlertTitle>
        <AlertDescription>Sem conexão</AlertDescription>
      </Alert>,
    )
    const alerta = screen.getByRole('alert')
    expect(alerta).toHaveTextContent('Falhou')
    expect(alerta).toHaveTextContent('Sem conexão')
    expect(alerta).toHaveAttribute('data-slot', 'alert')
  })
})
