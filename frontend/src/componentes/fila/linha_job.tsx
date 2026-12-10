// Linha da tabela de histórico: seleção, trabalho (com status e erro), projeto, GPU, horários e ações.
import type { JobResposta } from '@/api'
import { rotulo_referencia } from '@/rotulos'
import { ChipStatus } from '@/componentes/comum/chip_status'
import { SugestaoErro } from '@/componentes/comum/sugestao_erro'
import { Checkbox } from '@/components/ui/checkbox'
import { TableCell, TableRow } from '@/components/ui/table'
import { AcoesJob } from './acoes_job'
import { hora, termino } from './formatar_job'

interface Props {
  job: JobResposta
  projeto: string
  selecionado: boolean
  on_selecionar: (marcado: boolean) => void
  on_cancelar: () => void
  on_tentar: () => void
  on_descartar: () => void
}

export function LinhaJob({ job, projeto, selecionado, on_selecionar, ...acoes }: Props) {
  return (
    <TableRow data-testid={`linha-${job.id}`}>
      <TableCell>
        <Checkbox
          checked={selecionado}
          aria-label={`Selecionar ${job.id}`}
          data-testid={`selecionar-${job.id}`}
          onCheckedChange={(v) => on_selecionar(v === true)}
        />
      </TableCell>
      <TableCell className="whitespace-normal">
        <div className="font-medium">{rotulo_referencia(job.referencia, job.nome)}</div>
        <div className="mt-1">
          <ChipStatus status={job.status} />
        </div>
        {job.status === 'erro' && (
          <div className="mt-1 text-sm">
            {job.mensagem && <div className="text-destructive">{job.mensagem}</div>}
            {job.sugestao && <div><SugestaoErro sugestao={job.sugestao} /></div>}
          </div>
        )}
      </TableCell>
      <TableCell>{projeto}</TableCell>
      <TableCell>{job.gpu ?? '—'}</TableCell>
      <TableCell>{hora(job.criado_em)}</TableCell>
      <TableCell>{termino(job)}</TableCell>
      <TableCell>
        <AcoesJob status={job.status} {...acoes} />
      </TableCell>
    </TableRow>
  )
}
