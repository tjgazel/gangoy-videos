/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { toast } from 'sonner'
import { Toaster } from '@/components/ui/sonner'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Progress } from '@/components/ui/progress'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { icone_mdi, ICONES_MDI } from '@/lib/icones'

// frontend-react · 2.3 · extras do kit e mapa de ícones mdi → lucide-react.
describe('kit extras do estúdio (React)', () => {
  it('RadioGroup marca a opção clicada', async () => {
    const user = userEvent.setup()
    function Tela() {
      const [v, setV] = useState('a')
      return (
        <RadioGroup value={v} onValueChange={setV}>
          <RadioGroupItem value="a" id="ra" />
          <Label htmlFor="ra">Voz A</Label>
          <RadioGroupItem value="b" id="rb" />
          <Label htmlFor="rb">Voz B</Label>
        </RadioGroup>
      )
    }
    render(<Tela />)
    expect(screen.getByRole('radio', { name: 'Voz A' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Voz B' }))
    expect(screen.getByRole('radio', { name: 'Voz B' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Voz A' })).not.toBeChecked()
  })

  it('sonner mostra o toast no Toaster', async () => {
    render(<Toaster />)
    toast('Salvo com sucesso')
    expect(await screen.findByText('Salvo com sucesso')).toBeInTheDocument()
  })

  it('Checkbox, ToggleGroup, Collapsible e Popover respondem ao clique', async () => {
    const user = userEvent.setup()
    render(
      <div>
        <Checkbox aria-label="aceito" />
        <ToggleGroup type="single" defaultValue="x">
          <ToggleGroupItem value="x">X</ToggleGroupItem>
          <ToggleGroupItem value="y">Y</ToggleGroupItem>
        </ToggleGroup>
        <Collapsible>
          <CollapsibleTrigger>Mais</CollapsibleTrigger>
          <CollapsibleContent>Detalhes</CollapsibleContent>
        </Collapsible>
        <Popover>
          <PopoverTrigger>Abrir pop</PopoverTrigger>
          <PopoverContent>Conteúdo pop</PopoverContent>
        </Popover>
      </div>,
    )
    await user.click(screen.getByRole('checkbox', { name: 'aceito' }))
    expect(screen.getByRole('checkbox', { name: 'aceito' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Y' }))
    expect(screen.getByRole('radio', { name: 'Y' })).toBeChecked()
    expect(screen.queryByText('Detalhes')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Mais' }))
    expect(screen.getByText('Detalhes')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Abrir pop' }))
    expect(await screen.findByText('Conteúdo pop')).toBeInTheDocument()
  })

  it('Progress e Table montam', () => {
    const { container } = render(
      <div>
        <Progress value={40} />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Canal 1</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>,
    )
    expect(screen.getByRole('progressbar')).toHaveAttribute('data-slot', 'progress')
    expect(screen.getByRole('cell', { name: 'Canal 1' })).toBeInTheDocument()
  })
})

// Coleta os ícones mdi usados no renderer: strings "mdi-nome" e identificadores @mdi/js (mdiNome).
function arquivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) return arquivos(p)
    return /\.(ts|tsx)$/.test(e.name) ? [p] : []
  })
}
const kebab = (s: string) => s.replace(/[A-Z0-9]/g, (c) => '-' + c.toLowerCase())

describe('mapa de ícones mdi → lucide', () => {
  const usados = new Set<string>()
  for (const f of arquivos(path.resolve(__dirname, '../../../frontend/src'))) {
    const txt = readFileSync(f, 'utf8')
    for (const m of txt.matchAll(/['"`]mdi-([a-z0-9-]+)['"`]/g)) usados.add(`mdi-${m[1]}`)
    for (const m of txt.matchAll(/\bmdi([A-Z][A-Za-z0-9]+)\b/g)) usados.add('mdi' + kebab(m[1]!).replace(/^-/, '-'))
  }

  it('encontra ícones no código do renderer', () => {
    expect(usados.size).toBeGreaterThan(30)
  })

  it('todo ícone mdi usado em frontend/src tem entrada no mapa', () => {
    const faltando = [...usados].filter((n) => !(n in ICONES_MDI))
    expect(faltando).toEqual([])
  })

  it('icone_mdi devolve o componente e um fallback para nome desconhecido', () => {
    expect(icone_mdi('mdi-close')).toBe(ICONES_MDI['mdi-close'])
    expect(icone_mdi('mdi-inexistente-xyz')).toBeTypeOf('object')
    const Fallback = icone_mdi('mdi-inexistente-xyz')
    const { container } = render(<Fallback />)
    expect(container.querySelector('svg')).not.toBeNull()
  })
})
