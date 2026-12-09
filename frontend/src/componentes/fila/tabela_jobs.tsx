// Tabela do histórico de jobs (7 colunas) com seleção por linha e "selecionar todos".
import type { JobResposta } from '@/api'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useFilaStore } from '@/stores/fila'
import { LinhaJob } from './linha_job'

interface Props {
  jobs: JobResposta[]
  projetos: Record<string, string>
  selecionados: string[]
  todos_marcados: boolean
  on_marcar_todos: (marcado: boolean) => void
  on_selecionar: (id: string, marcado: boolean) => void
  on_agir: (acao: () => Promise<unknown>) => void
}

export function TabelaJobs({ jobs, projetos, selecionados, todos_marcados, on_marcar_todos, on_selecionar, on_agir }: Props) {
  const algum = selecionados.length > 0
  return (
    <Table data-testid="tabela-jobs">
      <TableHeader>
        <TableRow>
          <TableHead className="w-12">
            <Checkbox
              checked={todos_marcados ? true : algum ? 'indeterminate' : false}
              aria-label="Selecionar todos"
              data-testid="selecionar-todos"
              onCheckedChange={(v) => on_marcar_todos(v === true)}
            />
          </TableHead>
          <TableHead>Trabalho</TableHead>
          <TableHead>Projeto</TableHead>
          <TableHead>GPU</TableHead>
          <TableHead>Criado</TableHead>
          <TableHead>Término</TableHead>
          <TableHead className="text-right">Ações</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {jobs.length === 0 && (
          <TableRow>
            <TableCell colSpan={7} className="py-6 text-center text-muted-foreground">
              Nenhum job por aqui.
            </TableCell>
          </TableRow>
        )}
        {jobs.map((job) => (
          <LinhaJob
            key={job.id}
            job={job}
            projeto={(job.projeto_id && projetos[job.projeto_id]) || '—'}
            selecionado={selecionados.includes(job.id)}
            on_selecionar={(m) => on_selecionar(job.id, m)}
            on_cancelar={() => on_agir(() => useFilaStore.getState().cancelar(job.id))}
            on_tentar={() => on_agir(() => useFilaStore.getState().retomar(job.id))}
            on_descartar={() => on_agir(() => useFilaStore.getState().descartar(job.id))}
          />
        ))}
      </TableBody>
    </Table>
  )
}
