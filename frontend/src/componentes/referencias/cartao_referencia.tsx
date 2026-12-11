// Cartão de uma referência: nome, resumo, canais vinculados, estado, progresso e detalhe (quando aberta).
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import type { Referencia } from '@compartilhado/contratos/referencias'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ProgressoIndeterminado } from '@/componentes/comum/progresso_indeterminado'
import { use_jobs_de } from '@/hooks/use_jobs_de'
import { ChipEstado } from './chip_estado'
import { DetalheReferencia } from './detalhe_referencia'
import { TIPOS, estudados, job_do_video, selecionados } from './formatacao'

interface Props {
  referencia: Referencia
  aberta: boolean
  selecao: string[]
  estudando: boolean
  on_alternar: () => void
  on_excluir: () => void
  on_marcar: (video_id: string, marcado: boolean) => void
  on_estudar: () => void
  on_refazer: () => void
}

export function CartaoReferencia({ referencia: ref, aberta, selecao, estudando, on_alternar, on_excluir, on_marcar, on_estudar, on_refazer }: Props) {
  // Jobs `estudar_video` desta referência (referência `video:<ref>:<video>` na fila).
  const jobs = use_jobs_de({ tipo: 'video', referencia: `video:${ref.id}:` })
  const em_andamento = ref.estado === 'listando' || ref.estado === 'estudando'
  const sel = ref.videos.filter((v) => v.selecionado)
  const progresso =
    sel.length === 0
      ? 0
      : sel.reduce((t, v) => {
          const j = job_do_video(jobs, ref.id, v.video_id)
          return t + (v.estado === 'estudado' ? 100 : (j?.progresso ?? 0))
        }, 0) / sel.length
  const Seta = aberta ? ChevronUp : ChevronDown

  return (
    <Card className="mb-3 gap-0 py-0" data-testid="linha-referencia">
      <div className="flex flex-wrap items-center gap-3 p-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={aberta ? `Fechar ${ref.nome}` : `Abrir ${ref.nome}`}
          data-testid="abrir-referencia"
          onClick={on_alternar}
        >
          <Seta />
        </Button>
        <div className="grow">
          <div className="font-medium">{ref.nome}</div>
          <div className="text-sm text-muted-foreground">
            {TIPOS[ref.tipo]} · {ref.idioma ?? 'idioma ?'} · {estudados(ref)} de {selecionados(ref)} estudados · {ref.videos.length} vídeos
          </div>
          {ref.canais && ref.canais.length > 0 && (
            <div className="mt-1 text-sm text-muted-foreground" data-testid="canais-referencia">
              Usada em:{' '}
              {ref.canais.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && ', '}
                  <Link to={`/canais/${c.id}`} className="text-primary underline-offset-4 hover:underline">{c.nome}</Link>
                </span>
              ))}
            </div>
          )}
        </div>
        <ChipEstado estado={ref.estado} />
        {ref.estado === 'estudada' && (
          <Button type="button" variant="outline" size="sm" disabled={estudando} data-testid="btn-estudar-de-novo" onClick={on_refazer}>
            Estudar de novo
          </Button>
        )}
        <Button type="button" variant="ghost" size="icon" aria-label={`Excluir ${ref.nome}`} data-testid="excluir-referencia" onClick={on_excluir}>
          <Trash2 />
        </Button>
      </div>
      {ref.estado === 'erro' && ref.erro && <div className="px-4 pb-2 text-sm text-destructive">{ref.erro}</div>}
      {em_andamento && (
        <ProgressoIndeterminado
          valor={ref.estado === 'listando' ? null : progresso}
          aria-label={`Progresso de ${ref.nome}`}
          className="h-1"
        />
      )}
      {aberta && <DetalheReferencia referencia={ref} selecao={selecao} jobs={jobs} estudando={estudando} on_marcar={on_marcar} on_estudar={on_estudar} />}
    </Card>
  )
}
