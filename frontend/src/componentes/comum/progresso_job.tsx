// Progresso de um job: rótulo amigável, barra (acento ciano), "%", etapa, status e botão cancelar
// enquanto pendente ou executando (design D-10). Quem cancela é o pai (`on_cancelar`).
import { X } from 'lucide-react'
import { rotulo_referencia } from '@/rotulos'
import { Button } from '@/components/ui/button'
import { ProgressoIndeterminado } from './progresso_indeterminado'
import type { JobFila } from '@/stores/fila'
import { cn } from '@/lib/utils'
import { ChipStatus } from './chip_status'

interface Props {
  job: JobFila
  /** `compacto`: uma linha só (dock de altura fixa): sem a etapa e com barra fina. */
  compacto?: boolean
  on_cancelar?: () => void
}

export function ProgressoJob({ job, compacto, on_cancelar }: Props) {
  const rotulo = rotulo_referencia(job.referencia, job.nome)
  const progresso = Math.max(0, Math.min(100, job.progresso ?? 0))
  const ativo = job.status === 'pendente' || job.status === 'executando'
  // Interrompido por cancelamento do usuário aparece como "Cancelado".
  const status_chip = job.status === 'interrompido' && job.cancelado_em ? 'cancelado' : job.status

  return (
    <div data-testid="progresso-job">
      <div className="flex items-center gap-2">
        <span className="min-w-0 truncate text-sm font-medium" title={rotulo}>{rotulo}</span>
        {/* Compacto (topo): em janela estreita o selo some para o rótulo caber; a barra já mostra o andamento. */}
        <span className={cn('shrink-0', compacto && 'hidden xl:inline-flex')}>
          <ChipStatus status={status_chip} />
        </span>
        <span className="grow" />
        {ativo && (
          <span className="text-xs" data-testid="progresso-percentual">
            {progresso}%
          </span>
        )}
        {ativo && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Cancelar ${rotulo}`}
            data-testid="progresso-cancelar"
            onClick={on_cancelar}
          >
            <X />
          </Button>
        )}
      </div>
      {ativo && (
        <ProgressoIndeterminado
          valor={progresso}
          className={cn('mt-1', compacto ? 'h-[3px]' : 'h-1.5')}
        />
      )}
      {job.etapa && ativo && !compacto && (
        <div className="mt-1 text-xs text-muted-foreground" data-testid="progresso-etapa">
          {job.etapa}
        </div>
      )}
    </div>
  )
}
