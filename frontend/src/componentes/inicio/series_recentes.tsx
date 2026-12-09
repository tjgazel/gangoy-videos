// Séries atualizadas mais recentemente, de todos os canais, com a data relativa.
import { Link } from 'react-router'
import { ChevronRight, Clapperboard } from 'lucide-react'
import type { Projeto } from '@/api'

const relativo = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })
const UNIDADES: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000_000],
  ['month', 2_592_000_000],
  ['week', 604_800_000],
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
]

function data_relativa(ms: number): string {
  const diff = ms - Date.now()
  for (const [unidade, tamanho] of UNIDADES) {
    if (Math.abs(diff) >= tamanho) return relativo.format(Math.round(diff / tamanho), unidade)
  }
  return 'agora há pouco'
}

export function SeriesRecentes({ recentes }: { recentes: Projeto[] }) {
  if (recentes.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed px-4 py-6 text-sm text-muted-foreground">
        <Clapperboard className="size-5" aria-hidden="true" />
        Nenhuma série ainda. Abra um canal e crie a primeira.
      </div>
    )
  }
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {recentes.map((s) => (
        <li key={s.id}>
          <Link
            to={`/projetos/${s.id}`}
            data-testid="serie-recente"
            className="group flex items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-accent/40 focus-visible:bg-accent/40"
          >
            <div className="grid min-w-0 flex-1">
              <span className="truncate text-sm font-medium">{s.titulo}</span>
              <span className="truncate text-xs text-muted-foreground">{s.canal_nome ?? 'Sem canal'}</span>
            </div>
            <span className="text-xs whitespace-nowrap text-muted-foreground">{data_relativa(s.atualizado_em)}</span>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
