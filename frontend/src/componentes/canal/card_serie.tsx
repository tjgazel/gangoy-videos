// Card de uma série na aba Séries do canal: título, modelo, data de atualização relativa e a barra com
// os 6 pontos de etapa (cor + ícone + texto acessível do estado). O card inteiro é um link para /projetos/<id>.
import type { ComponentType } from 'react'
import { Link } from 'react-router'
import { ChevronRight, Circle, CircleAlert, CircleCheck, CircleDashed, Clock, Cpu, Lock } from 'lucide-react'
import { ORDEM_ETAPAS, type EstadoEtapa, type Etapa, type IdEtapa } from '@compartilhado/contratos'
import type { Projeto } from '@/api'
import { STATUS_UI } from '@/rotulos'
import { cn } from '@/lib/utils'

const NOMES: Record<IdEtapa, string> = {
  roteiro: 'Roteiro',
  personagens: 'Personagens',
  cenas: 'Cenas',
  voz: 'Voz',
  render: 'Render',
  montagem: 'Montagem',
}

// Cor (fundo do ponto) e ícone por estado; o texto vem do mapa único de `rotulos.ts`.
const VISUAL: Record<EstadoEtapa, { classe: string; Icone: ComponentType<{ className?: string }> }> = {
  pronta: { classe: 'bg-sucesso/15 text-sucesso', Icone: CircleCheck },
  andamento: { classe: 'bg-info/15 text-info', Icone: Clock },
  pendente: { classe: 'bg-aviso/15 text-aviso', Icone: Circle },
  bloqueada: { classe: 'bg-muted text-muted-foreground', Icone: Lock },
  erro: { classe: 'bg-destructive/15 text-destructive', Icone: CircleAlert },
}

const relativo = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })
const UNIDADES: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000_000],
  ['month', 2_592_000_000],
  ['week', 604_800_000],
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
]

function data_relativa(ts: number): string {
  const diff = ts - Date.now()
  for (const [unidade, tamanho] of UNIDADES) {
    if (Math.abs(diff) >= tamanho) return relativo.format(Math.round(diff / tamanho), unidade)
  }
  return 'agora há pouco'
}

interface Props {
  serie: Projeto
  etapas?: Etapa[]
}

export function CardSerie({ serie, etapas }: Props) {
  return (
    <Link
      to={`/projetos/${serie.id}`}
      aria-label={`Abrir a série ${serie.titulo}`}
      data-testid="card-serie"
      className="group flex flex-col gap-4 rounded-xl border bg-card p-5 text-card-foreground shadow-sm transition-colors duration-150 outline-none hover:border-primary/40 hover:bg-accent/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="line-clamp-2 min-w-0 text-base leading-snug font-semibold" title={serie.titulo}>
          {serie.titulo}
        </h3>
        <ChevronRight
          className="mt-0.5 size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          aria-hidden="true"
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex min-w-0 items-center gap-1">
          <Cpu className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{serie.modelo}</span>
        </span>
        <time dateTime={new Date(serie.atualizado_em).toISOString()} title={new Date(serie.atualizado_em).toLocaleString('pt-BR')}>
          Atualizada {data_relativa(serie.atualizado_em)}
        </time>
      </div>

      <div role="group" aria-label="Etapas da série" data-testid="barra-etapas" className="mt-auto flex items-center gap-1">
        {ORDEM_ETAPAS.map((id) => {
          const etapa = etapas?.find((e) => e.id === id)
          const texto = etapa ? (STATUS_UI[etapa.estado]?.texto ?? etapa.estado).toLowerCase() : 'sem informação'
          const rotulo = `${NOMES[id]}: ${texto}`
          const visual = etapa ? VISUAL[etapa.estado] : undefined
          const Icone = visual?.Icone ?? CircleDashed
          return (
            <span
              key={id}
              role="img"
              aria-label={rotulo}
              title={rotulo}
              data-testid="ponto-etapa"
              className={cn('flex h-6 flex-1 items-center justify-center rounded-md', visual?.classe ?? 'bg-muted text-muted-foreground opacity-50')}
            >
              <Icone className="size-3.5" aria-hidden="true" />
            </span>
          )
        })}
      </div>
    </Link>
  )
}
