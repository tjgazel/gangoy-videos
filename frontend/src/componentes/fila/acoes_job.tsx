// Ações de um job conforme o estado: cancelar (pendente/executando), tentar de novo
// (erro/interrompido) e descartar (finalizados). Candidata a reuso na gaveta/dock da fila.
import { Button } from '@/components/ui/button'
import { FINALIZADOS, RETOMAVEIS } from './formatar_job'

interface Props {
  status: string
  on_cancelar: () => void
  on_tentar: () => void
  on_descartar: () => void
}

export function AcoesJob({ status, on_cancelar, on_tentar, on_descartar }: Props) {
  return (
    <div className="flex justify-end whitespace-nowrap">
      {(status === 'pendente' || status === 'executando') && (
        <Button type="button" size="sm" variant="ghost" data-testid="acao-cancelar" onClick={on_cancelar}>
          Cancelar
        </Button>
      )}
      {RETOMAVEIS.includes(status) && (
        <Button type="button" size="sm" variant="ghost" data-testid="acao-tentar" onClick={on_tentar}>
          Tentar de novo
        </Button>
      )}
      {FINALIZADOS.includes(status) && (
        <Button type="button" size="sm" variant="ghost" data-testid="acao-descartar" onClick={on_descartar}>
          Descartar
        </Button>
      )}
    </div>
  )
}
