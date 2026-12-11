// formatos · 5.3 · Acompanhamento do job `gerar_formato`: andamento enquanto roda, mensagem se terminar com erro.
import { X } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ProgressoJob } from '@/componentes/comum/progresso_job'
import { useFilaStore, type JobFila } from '@/stores/fila'

export function GeracaoFormato({ job, ao_fechar }: { job: JobFila; ao_fechar: () => void }) {
  const ativo = job.status === 'pendente' || job.status === 'executando'
  if (ativo) {
    return (
      <div className="flex flex-col gap-2 rounded-lg border p-3" data-testid="geracao-formato">
        <p className="text-sm font-medium">Gerando o formato a partir das referências…</p>
        <ProgressoJob job={job} on_cancelar={() => void useFilaStore.getState().cancelar(job.id).catch(() => {})} />
      </div>
    )
  }
  return (
    <Alert variant="destructive" data-testid="geracao-formato">
      <AlertTitle>Não foi possível gerar o formato</AlertTitle>
      <AlertDescription>
        <p>{job.mensagem ?? 'A geração foi interrompida.'}</p>
        {job.sugestao ? <p>{job.sugestao}</p> : null}
        <Button type="button" variant="ghost" size="sm" className="mt-1 w-fit" onClick={ao_fechar}><X /> Fechar</Button>
      </AlertDescription>
    </Alert>
  )
}
