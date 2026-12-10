// Gaveta da fila: jobs agrupados por situação, com progresso, cancelar (pendente ou executando) e
// retomar (interrompido ou com erro). Usada dentro do painel do dock (design D-10).
import { useMemo } from 'react'
import { useNavigate } from 'react-router'
import { SugestaoErro } from '@/componentes/comum/sugestao_erro'
import { rotulo_referencia } from '@/rotulos'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ProgressoJob } from '@/componentes/comum/progresso_job'
import { ativos, com_erro, concluidos, interrompidos, pendentes, useFilaStore, type JobFila } from '@/stores/fila'

interface Props {
  on_erro: (mensagem: string) => void
}

interface Grupo {
  titulo: string
  itens: JobFila[]
}

export function GavetaFila({ on_erro }: Props) {
  const jobs = useFilaStore((s) => s.jobs)
  const cancelar_job = useFilaStore((s) => s.cancelar)
  const retomar_job = useFilaStore((s) => s.retomar)
  const navegar = useNavigate()

  const grupos = useMemo<Grupo[]>(() => {
    const estado = { jobs }
    const todos: Grupo[] = [
      { titulo: 'Em execução', itens: ativos(estado) },
      { titulo: 'Pendentes', itens: pendentes(estado) },
      { titulo: 'Interrompidos', itens: interrompidos(estado) },
      { titulo: 'Com erro', itens: com_erro(estado) },
      { titulo: 'Concluídos', itens: concluidos(estado) },
    ]
    return todos.filter((g) => g.itens.length > 0)
  }, [jobs])

  function cancelar(job: JobFila): void {
    cancelar_job(job.id).catch((e: unknown) => {
      on_erro(e instanceof Error && e.message ? e.message : 'Não foi possível cancelar o job.')
    })
  }

  function retomar(job: JobFila): void {
    retomar_job(job.id).catch(() => {
      on_erro(`Não foi possível retomar “${rotulo_referencia(job.referencia, job.nome)}”.`)
    })
  }

  return (
    <div data-testid="gaveta-fila">
      {jobs.length === 0 ? (
        <div className="text-sm" data-testid="painel-vazio">
          Nenhum job na fila.
        </div>
      ) : (
        grupos.map((grupo) => (
          <div key={grupo.titulo} className="mb-3" data-testid="painel-grupo" data-grupo={grupo.titulo}>
            <div className="mb-1 text-xs text-muted-foreground">
              {grupo.titulo} ({grupo.itens.length})
            </div>
            {grupo.itens.map((job) => (
              <div key={job.id}>
                <div className="flex items-center gap-2 py-1" data-testid="painel-job">
                  <div className="grow">
                    <ProgressoJob job={job} on_cancelar={() => cancelar(job)} />
                  </div>
                  {job.gpu && (
                    <Badge variant="outline" data-testid="painel-job-gpu">
                      {job.gpu}
                    </Badge>
                  )}
                  {(job.status === 'interrompido' || job.status === 'erro') && (
                    <Button size="xs" variant="secondary" data-testid="retomar-job" onClick={() => retomar(job)}>
                      Retomar
                    </Button>
                  )}
                </div>
                {job.status === 'erro' && job.mensagem && (
                  <div className="ps-4 text-xs text-destructive" data-testid="painel-erro-mensagem">
                    {job.mensagem}
                  </div>
                )}
                {job.status === 'erro' && job.sugestao && (
                  <div className="ps-4 text-xs" data-testid="painel-erro-sugestao">
                    <SugestaoErro sugestao={job.sugestao} />
                  </div>
                )}
              </div>
            ))}
          </div>
        ))
      )}
      <div className="flex justify-end">
        <Button size="xs" variant="ghost" data-testid="ver-todos-jobs" onClick={() => void navegar('/jobs')}>
          Ver todos
        </Button>
      </div>
    </div>
  )
}
