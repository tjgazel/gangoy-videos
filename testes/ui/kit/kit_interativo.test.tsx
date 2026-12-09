import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Switch } from '@/components/ui/switch'
import {
  Sidebar,
  SidebarContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from '@/components/ui/sidebar'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

// frontend-react · 2.2 · kit interativo (Radix por baixo).
describe('kit interativo do estúdio (React)', () => {
  it('Dialog abre ao clicar no gatilho e mostra o título', async () => {
    const user = userEvent.setup()
    render(
      <Dialog>
        <DialogTrigger>Abrir</DialogTrigger>
        <DialogContent>
          <DialogTitle>Novo canal</DialogTitle>
          <DialogDescription>Preencha os dados</DialogDescription>
        </DialogContent>
      </Dialog>,
    )
    expect(document.querySelector('[data-slot="dialog-title"]')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(document.querySelector('[data-slot="dialog-title"]')).toHaveTextContent('Novo canal')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('Tabs troca o conteúdo ao pressionar outro gatilho', async () => {
    const user = userEvent.setup()
    function Tela() {
      const [aba, setAba] = useState('geral')
      return (
        <Tabs value={aba} onValueChange={setAba}>
          <TabsList>
            <TabsTrigger value="geral">Geral</TabsTrigger>
            <TabsTrigger value="vozes">Vozes</TabsTrigger>
          </TabsList>
          <TabsContent value="geral">Conteúdo geral</TabsContent>
          <TabsContent value="vozes">Conteúdo vozes</TabsContent>
        </Tabs>
      )
    }
    render(<Tela />)
    expect(screen.getByText('Conteúdo geral')).toBeInTheDocument()
    expect(screen.queryByText('Conteúdo vozes')).toBeNull()
    const vozes = screen.getByRole('tab', { name: 'Vozes' })
    await user.click(vozes)
    expect(vozes).toHaveAttribute('data-state', 'active')
    expect(screen.getByText('Conteúdo vozes')).toBeInTheDocument()
    expect(screen.queryByText('Conteúdo geral')).toBeNull()
  })

  it('Switch liga com clique e emite o novo valor', async () => {
    const user = userEvent.setup()
    function Tela() {
      const [ligado, setLigado] = useState(false)
      return <Switch checked={ligado} onCheckedChange={setLigado} />
    }
    render(<Tela />)
    const botao = screen.getByRole('switch')
    expect(botao).toHaveAttribute('data-state', 'unchecked')
    await user.click(botao)
    expect(screen.getByRole('switch')).toHaveAttribute('data-state', 'checked')
  })

  it('SidebarProvider com Sidebar e menu monta sem erro', () => {
    const { container } = render(
      <SidebarProvider>
        <Sidebar>
          <SidebarContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton>Canais</SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarContent>
        </Sidebar>
      </SidebarProvider>,
    )
    expect(container.querySelector('[data-slot="sidebar-wrapper"]')).not.toBeNull()
    expect(container).toHaveTextContent('Canais')
  })

  it('Select abre a lista e escolhe uma opção', async () => {
    const user = userEvent.setup()
    function Tela() {
      const [v, setV] = useState('a')
      return (
        <Select value={v} onValueChange={setV}>
          <SelectTrigger aria-label="idioma">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="a">Português</SelectItem>
            <SelectItem value="b">Inglês</SelectItem>
          </SelectContent>
        </Select>
      )
    }
    render(<Tela />)
    const gatilho = screen.getByRole('combobox', { name: 'idioma' })
    expect(gatilho).toHaveTextContent('Português')
    await user.click(gatilho)
    await user.click(await screen.findByRole('option', { name: 'Inglês' }))
    expect(screen.getByRole('combobox', { name: 'idioma' })).toHaveTextContent('Inglês')
  })

  it('Sheet abre pelo gatilho e Tooltip mostra o texto ao passar o mouse', async () => {
    const user = userEvent.setup()
    render(
      <TooltipProvider>
        <Sheet>
          <SheetTrigger>Menu</SheetTrigger>
          <SheetContent>
            <SheetTitle>Painel</SheetTitle>
            <SheetDescription>Lateral</SheetDescription>
          </SheetContent>
        </Sheet>
        <Tooltip>
          <TooltipTrigger>Ajuda</TooltipTrigger>
          <TooltipContent>Dica útil</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Menu' }))
    expect(await screen.findByText('Painel')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.hover(screen.getByRole('button', { name: 'Ajuda' }))
    expect((await screen.findAllByText('Dica útil')).length).toBeGreaterThan(0)
  })

  it('Separator, Skeleton e Avatar montam com os data-slot', () => {
    const { container } = render(
      <div>
        <Separator />
        <Skeleton className="h-4" />
        <Avatar>
          <AvatarFallback>GV</AvatarFallback>
        </Avatar>
      </div>,
    )
    expect(container.querySelector('[data-slot="separator"]')).not.toBeNull()
    expect(container.querySelector('[data-slot="skeleton"]')).not.toBeNull()
    expect(container.querySelector('[data-slot="avatar"]')).toHaveTextContent('GV')
  })
})
