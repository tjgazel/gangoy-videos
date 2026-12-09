// Barra de progresso de download de um arquivo de modelo, com percentual e fase.
import type { ModeloProgresso } from '@compartilhado/contratos'
import { Progress } from '@/components/ui/progress'
import { fase_texto, percentual, tamanho_legivel } from './util_modelos'

export interface BarraProgressoModeloProps {
  progresso: ModeloProgresso | undefined
  /** `data-testid` do contêiner e do percentual (variam entre catálogo e pacote). */
  testid_progresso: string
  testid_percentual: string
  mostrar_bytes?: boolean
}

export function BarraProgressoModelo({ progresso, testid_progresso, testid_percentual, mostrar_bytes }: BarraProgressoModeloProps) {
  const pct = percentual(progresso)
  return (
    <div className="mt-3" data-testid={testid_progresso}>
      <Progress value={pct} className="h-1.5 bg-progresso/20 [&>div]:bg-progresso" aria-label="Progresso do download" />
      <div className="mt-1 text-xs">
        <span data-testid={testid_percentual}>{pct}%</span>
        {' · '}
        {fase_texto(progresso)}
        {mostrar_bytes && progresso?.total
          ? ` · ${tamanho_legivel(progresso.bytes ?? 0)} de ${tamanho_legivel(progresso.total)}`
          : null}
      </div>
    </div>
  )
}
