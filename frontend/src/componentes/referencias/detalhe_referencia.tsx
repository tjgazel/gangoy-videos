// Detalhe de uma referência aberta: vídeos, contador da seleção, "Estudar" e fichas.
import { Loader2 } from 'lucide-react'
import { MAX_SELECAO, MIN_SELECAO } from '@compartilhado/contratos/referencias'
import type { Referencia } from '@compartilhado/contratos/referencias'
import { Button } from '@/components/ui/button'
import type { JobFila } from '@/stores/fila'
import { FichaReferencia } from './ficha_referencia'
import { TabelaVideos } from './tabela_videos'

interface Props {
  referencia: Referencia
  selecao: string[]
  jobs: JobFila[]
  estudando: boolean
  on_marcar: (video_id: string, marcado: boolean) => void
  on_estudar: () => void
}

export function DetalheReferencia({ referencia, selecao, jobs, estudando, on_marcar, on_estudar }: Props) {
  const pode = referencia.estado !== 'listando' && selecao.length >= MIN_SELECAO && selecao.length <= MAX_SELECAO
  return (
    <div className="p-3" data-testid="detalhe-referencia">
      <TabelaVideos referencia={referencia} selecao={selecao} jobs={jobs} on_marcar={on_marcar} />
      <div className="mt-3 flex items-center gap-3">
        <span data-testid="contador-selecao">{selecao.length} de {MIN_SELECAO}–{MAX_SELECAO}</span>
        <span className="grow" />
        <Button type="button" disabled={!pode || estudando} data-testid="btn-estudar-referencia" onClick={on_estudar}>
          {estudando && <Loader2 className="animate-spin" aria-hidden="true" />}
          Estudar
        </Button>
      </div>
      <div data-testid="area-ficha" className="mt-3">
        <FichaReferencia referencia={referencia} />
      </div>
    </div>
  )
}
