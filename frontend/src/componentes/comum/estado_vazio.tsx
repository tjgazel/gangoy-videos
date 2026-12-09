// Estado vazio (ou de falha) em destaque: caixa de borda tracejada com ícone, título, texto e ação.
// Diferente de EstadoTela, que é o estado compacto de listas dentro de uma página.
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface EstadoVazioProps {
  icone: LucideIcon
  titulo: string
  texto?: string
  /** Ação (botão ou link) abaixo do texto. */
  children?: ReactNode
  /** `alert` quando o estado é uma falha. */
  role?: 'alert'
  testid?: string
  className?: string
}

export function EstadoVazio({ icone: Icone, titulo, texto, children, role, testid, className }: EstadoVazioProps) {
  return (
    <div
      role={role} data-testid={testid}
      className={cn('flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-16 text-center', className)}
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-muted">
        <Icone className="size-6 text-muted-foreground" aria-hidden="true" />
      </div>
      <div className="grid gap-1">
        <p className="font-medium">{titulo}</p>
        {texto && <p className="max-w-sm text-sm text-muted-foreground">{texto}</p>}
      </div>
      {children}
    </div>
  )
}
