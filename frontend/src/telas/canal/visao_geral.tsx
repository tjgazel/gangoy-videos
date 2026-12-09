// Aba Visão geral do canal: números (séries e referências) e as séries recentes
// (até 5, com data relativa e link para /projetos/<id>). Sem séries, oferece "Criar primeira série".
import { useMemo, type ComponentType } from 'react'
import { Link } from 'react-router'
import { CircleAlert, ChevronRight, Clapperboard, ListVideo, Plus, RotateCw, Telescope } from 'lucide-react'
import { listar_series, type CanalDetalhado } from '@/api'
import { EstadoVazio } from '@/componentes/comum/estado_vazio'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { use_carregar } from '@/hooks/use_carregar'
import { cn } from '@/lib/utils'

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

interface Numero {
  chave: string
  rotulo: string
  valor: number
  Icone: ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' }>
}

export default function VisaoGeral({ canal }: { canal: CanalDetalhado }) {
  const { dados, carregando, erro, recarregar } = use_carregar((_sinal) => listar_series(canal.id), [canal.id])
  const series = useMemo(() => dados ?? [], [dados])
  // A API já devolve da mais recente para a mais antiga; reordenamos pela última atualização.
  const recentes = useMemo(() => [...series].sort((a, b) => b.atualizado_em - a.atualizado_em).slice(0, 5), [series])

  // Episódios: o Projeto (série) não traz contagem de episódios hoje, então o cartão fica de fora.
  const numeros: Numero[] = [
    { chave: 'num-series', rotulo: series.length === 1 ? 'Série' : 'Séries', valor: series.length, Icone: ListVideo },
    {
      chave: 'num-referencias',
      rotulo: canal.referencias.length === 1 ? 'Referência' : 'Referências',
      valor: canal.referencias.length,
      Icone: Telescope,
    },
  ]
  const mensagem_erro = erro ? (erro instanceof Error ? erro.message : 'Erro ao carregar as séries.') : null

  return (
    <div className="flex flex-col gap-6" data-testid="aba-visao-geral">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {numeros.map(({ chave, rotulo, valor, Icone }) => (
          <div key={chave} className="flex items-center gap-4 rounded-xl border bg-card p-5">
            <div className="flex size-10 items-center justify-center rounded-lg bg-muted">
              <Icone className="size-5 text-muted-foreground" aria-hidden="true" />
            </div>
            <div className="grid">
              {carregando && chave === 'num-series' ? (
                <Skeleton className="h-7 w-8" />
              ) : (
                <span data-testid={chave} className="text-2xl font-semibold tabular-nums">
                  {valor}
                </span>
              )}
              <span className="text-xs text-muted-foreground">{rotulo}</span>
            </div>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Séries recentes</h2>
          {series.length > 0 && (
            <Link to={`/canais/${canal.id}/series`} className="text-xs text-muted-foreground transition-colors hover:text-foreground">
              Ver todas
            </Link>
          )}
        </div>

        {carregando ? (
          <div className="grid gap-2" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : mensagem_erro ? (
          <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-6 py-10 text-center">
            <CircleAlert className="size-6 text-destructive" aria-hidden="true" />
            <p className="text-sm">{mensagem_erro}</p>
            <Button variant="outline" size="sm" onClick={() => void recarregar()}>
              <RotateCw aria-hidden="true" />
              Tentar de novo
            </Button>
          </div>
        ) : series.length === 0 ? (
          <EstadoVazio
            icone={Clapperboard} titulo="Nenhuma série ainda" className="py-14"
            texto="Cada série do canal vira uma playlist, com seus episódios."
          >
            <Link to={`/canais/${canal.id}/series/nova`} className={cn(buttonVariants())}>
              <Plus aria-hidden="true" />
              Criar primeira série
            </Link>
          </EstadoVazio>
        ) : (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {recentes.map((s) => (
              <li key={s.id}>
                <Link
                  to={`/projetos/${s.id}`}
                  data-testid="serie-recente"
                  className="group flex items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-accent/40 focus-visible:bg-accent/40"
                >
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.titulo}</span>
                  <span className="text-xs whitespace-nowrap text-muted-foreground">{data_relativa(s.atualizado_em)}</span>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
