// Seção que abre e fecha, com o título dentro de uma borda e um chevron que gira ao abrir.
// `forcar_montagem` mantém o conteúdo no DOM quando fechado (escondido), para quem precisa dele montado.
import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'

export interface SecaoRecolhivelProps {
  titulo: ReactNode
  children: ReactNode
  open?: boolean
  on_open_change?: (aberto: boolean) => void
  forcar_montagem?: boolean
  /** data-testid da seção inteira. */
  testid?: string
  /** data-testid do gatilho (o título clicável). */
  testid_gatilho?: string
  className?: string
  /** Classes do conteúdo; o padrão é `space-y-4`. */
  className_conteudo?: string
}

export function SecaoRecolhivel(p: SecaoRecolhivelProps) {
  return (
    <Collapsible
      open={p.open} onOpenChange={p.on_open_change} className={cn('rounded-md border', p.className)} data-testid={p.testid}
    >
      <CollapsibleTrigger
        className="group flex w-full items-center justify-between p-3 text-left text-sm font-medium" data-testid={p.testid_gatilho}
      >
        {p.titulo}
        <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent
        forceMount={p.forcar_montagem ? true : undefined}
        className={cn('p-3 pt-0', p.className_conteudo ?? 'space-y-4', p.forcar_montagem && 'data-[state=closed]:hidden')}
      >
        {p.children}
      </CollapsibleContent>
    </Collapsible>
  )
}
