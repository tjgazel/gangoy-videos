// Barra de progresso no token `progresso`. Sem `valor` (null/undefined) o progresso é indeterminado:
// barra cheia pulsando. Com `valor` (0 a 100), mostra o avanço.
import type { ComponentProps } from 'react'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

export interface ProgressoIndeterminadoProps extends Omit<ComponentProps<typeof Progress>, 'value'> {
  valor?: number | null
}

export function ProgressoIndeterminado({ valor, className, ...resto }: ProgressoIndeterminadoProps) {
  const indeterminado = valor == null
  return (
    <Progress
      value={indeterminado ? 100 : valor}
      className={cn('bg-progresso/20 *:data-[slot=progress-indicator]:bg-progresso', indeterminado && 'animate-pulse', className)}
      {...resto}
    />
  )
}
