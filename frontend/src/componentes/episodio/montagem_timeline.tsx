// Timeline horizontal da etapa Montagem (voz-e-montagem-na-tela · D13): um bloco por cena, em ordem,
// com miniatura, duração e indicador de áudio. Cena sem clipe aparece marcada como faltante.
// Só apresenta: os dados vêm de GET /api/projetos/:id/montagem.
// Props: `cenas` (EstadoMontagem['cenas'], já em ordem) e `episodios` (opcional; com mais de um, agrupa
// as cenas por episódio, pela contagem `cenas` de cada um, com cabeçalho "Episódio N · Título").
import { AlertCircle, Volume2, VolumeOff } from 'lucide-react'
import { url_api_midia, type EstadoMontagem } from '@/api'
import { cn } from '@/lib/utils'

type Cena = EstadoMontagem['cenas'][number]

export interface MontagemTimelineProps {
  cenas: EstadoMontagem['cenas']
  episodios?: EstadoMontagem['episodios']
  className?: string
}

interface Grupo {
  numero: number
  titulo: string
  cenas: Cena[]
}

// Com mais de um episódio, as cenas são fatiadas pela contagem de cada episódio; senão, um grupo único.
export function agrupar_cenas(cenas: Cena[], episodios?: EstadoMontagem['episodios']): Grupo[] {
  if ((episodios?.length ?? 0) <= 1) return [{ numero: 0, titulo: '', cenas }]
  let inicio = 0
  const lista = [...(episodios ?? [])]
    .sort((a, b) => a.numero - b.numero)
    .map((e) => {
      const fatia = cenas.slice(inicio, inicio + e.cenas)
      inicio += e.cenas
      return { numero: e.numero, titulo: e.titulo, cenas: fatia }
    })
  // Cenas além da soma dos episódios ficam no último grupo, para nada sumir da timeline.
  if (inicio < cenas.length) lista[lista.length - 1].cenas.push(...cenas.slice(inicio))
  return lista
}

function duracao_legivel(s: number | null): string {
  return s === null ? '—' : `${s.toFixed(1).replace('.', ',')} s`
}

function Clipe({ c }: { c: Cena }) {
  return (
    <div
      className="flex w-[140px] shrink-0 flex-col"
      role="listitem"
      data-testid={`clipe-${c.ordem}`}
    >
      <div className={cn('relative aspect-video overflow-hidden rounded-md bg-muted', !c.video && 'border border-dashed border-destructive')}>
        {c.miniatura && <img className="block size-full object-cover" src={url_api_midia(c.miniatura)} alt={`Miniatura da cena ${c.ordem}`} />}
        {!c.video && (
          <div className="absolute inset-0 flex items-center justify-center gap-1 text-destructive" data-testid="clipe-faltante">
            <AlertCircle className="size-[18px]" aria-hidden="true" />
            <span className="text-xs">Sem clipe</span>
          </div>
        )}
      </div>
      <div className="mt-1 flex items-center gap-1">
        <span className="text-sm font-medium">Cena {c.ordem}</span>
        <span className="grow" />
        {c.audio_exigido && c.audio && (
          <Volume2 className="size-4 text-sucesso" role="img" aria-label={`Cena ${c.ordem} com áudio`} data-testid="audio-ok" />
        )}
        {c.audio_exigido && !c.audio && (
          <VolumeOff className="size-4 text-aviso" role="img" aria-label={`Cena ${c.ordem} sem áudio`} data-testid="audio-ausente" />
        )}
      </div>
      <span className="text-xs text-muted-foreground">{duracao_legivel(c.duracao_s)}</span>
    </div>
  )
}

export function MontagemTimeline({ cenas, episodios, className }: MontagemTimelineProps) {
  const com_cabecalho = (episodios?.length ?? 0) > 1
  const grupos = agrupar_cenas(cenas, episodios)
  return (
    <div className={cn('flex gap-3 overflow-x-auto pb-2', className)} data-testid="montagem-timeline" role="list">
      {grupos.map((g) => {
        const clipes = g.cenas.map((c) => <Clipe key={c.ordem} c={c} />)
        // Sem cabeçalho, os clipes ficam direto na faixa, como a lista plana de antes.
        if (!com_cabecalho) return clipes
        return (
          <div key={g.numero} className="flex flex-col" data-testid="grupo-timeline">
            <h3 className="mb-2 text-sm font-medium" data-testid="cabecalho-timeline">
              Episódio {g.numero}
              {g.titulo ? ` · ${g.titulo}` : ''}
            </h3>
            <div className="flex gap-3">{clipes}</div>
          </div>
        )
      })}
    </div>
  )
}
