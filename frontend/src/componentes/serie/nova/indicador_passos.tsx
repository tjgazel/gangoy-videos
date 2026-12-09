// Cabeçalho do wizard "Nova série": os passos numerados (Ideia e Técnica), com o atual destacado
// e os concluídos marcados. Não é a BarraEtapas dos comuns (aquela mostra as 6 etapas do pipeline).
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface IndicadorPassosProps {
  passos: string[]
  /** Passo atual, de 1 em diante. */
  atual: number
}

export function IndicadorPassos({ passos, atual }: IndicadorPassosProps) {
  return (
    <ol className="flex items-center gap-3 border-b p-4" aria-label="Passos do wizard">
      {passos.map((titulo, i) => {
        const numero = i + 1
        const concluido = numero < atual
        return (
          <li key={titulo} className="flex flex-1 items-center gap-3" aria-current={numero === atual ? 'step' : undefined}>
            <span
              aria-hidden="true"
              className={cn(
                'flex size-7 items-center justify-center rounded-full border text-sm',
                numero <= atual ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground',
              )}
            >
              {concluido ? <Check className="size-4" /> : numero}
            </span>
            <span className={cn('text-sm', numero === atual ? 'font-medium' : 'text-muted-foreground')}>{titulo}</span>
            {numero < passos.length && <span aria-hidden="true" className="h-px flex-1 bg-border" />}
          </li>
        )
      })}
    </ol>
  )
}
