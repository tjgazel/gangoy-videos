// Linha de um job ativo ou na fila na tela Início (executando mostra a barra e o percentual).
import { Loader2 } from 'lucide-react'
import { rotulo_job } from '@/rotulos'
import type { JobFila } from '@/stores/fila'

function progresso(job: JobFila): number {
  return Math.max(0, Math.min(100, Math.round(job.progresso ?? 0)))
}

export function ItemJob({ job }: { job: JobFila }) {
  const executando = job.status === 'executando'
  return (
    <li data-testid="job-inicio" className="flex flex-col gap-2 px-4 py-3">
      <div className="flex items-center gap-3">
        {executando ? (
          <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
        ) : (
          <span className="size-2 rounded-full bg-muted-foreground/50" aria-hidden="true" />
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{rotulo_job(job.nome)}</span>
        <span className="text-xs whitespace-nowrap text-muted-foreground">{executando ? 'Executando' : 'Na fila'}</span>
        {executando && <span className="w-10 text-right text-xs tabular-nums">{progresso(job)}%</span>}
      </div>
      {executando && (
        <div
          className="h-1.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={progresso(job)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Progresso de ${rotulo_job(job.nome)}`}
        >
          <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${progresso(job)}%` }} />
        </div>
      )}
    </li>
  )
}
