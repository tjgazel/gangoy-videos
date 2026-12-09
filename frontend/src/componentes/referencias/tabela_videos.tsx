// Vídeos de uma referência: seleção (1 a 10), duração, views, data e estado (com % do job em curso).
import type { Referencia } from '@compartilhado/contratos/referencias'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table'
import type { JobFila } from '@/stores/fila'
import { ChipEstado } from './chip_estado'
import { data_video, job_do_video, mmss } from './formatacao'

interface Props {
  referencia: Referencia
  selecao: string[]
  jobs: JobFila[]
  on_marcar: (video_id: string, marcado: boolean) => void
}

export function TabelaVideos({ referencia: ref, selecao, jobs, on_marcar }: Props) {
  function pct(video_id: string, estudando: boolean): string {
    const j = estudando ? job_do_video(jobs, ref.id, video_id) : undefined
    return j && typeof j.progresso === 'number' ? ` ${Math.round(j.progresso)}%` : ''
  }
  return (
    <Table>
      <TableBody>
        {ref.videos.map((v) => (
          <TableRow key={v.id} data-testid={`video-${v.video_id}`}>
            <TableCell className="w-12">
              <Checkbox
                checked={selecao.includes(v.video_id)}
                aria-label={`Selecionar ${v.titulo}`}
                data-testid="selecao-video"
                onCheckedChange={(c) => on_marcar(v.video_id, c === true)}
              />
            </TableCell>
            <TableCell className="whitespace-normal">{v.titulo}</TableCell>
            <TableCell className="whitespace-nowrap">{mmss(v.duracao_s)}</TableCell>
            <TableCell className="whitespace-nowrap">{v.views === null ? '—' : `${v.views.toLocaleString('pt-BR')} views`}</TableCell>
            <TableCell className="whitespace-nowrap">{data_video(ref, v)}</TableCell>
            <TableCell className="whitespace-nowrap">
              <ChipEstado estado={v.estado} sufixo={pct(v.video_id, v.estado === 'estudando')} />
              {v.estado === 'erro' && v.erro && <div className="text-sm text-destructive">{v.erro}</div>}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
