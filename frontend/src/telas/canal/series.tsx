// Aba Séries do canal: busca por título (ignora maiúsculas e acentos), "Nova série" (wizard em
// /canais/<id>/series/nova) e grade de cards com os 6 pontos de etapa. O pipeline de cada série é
// carregado depois da lista (allSettled): uma falha deixa só a barra daquele card neutra.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { AlertCircle, Clapperboard, Plus, RotateCw, Search } from 'lucide-react'
import type { Etapa } from '@compartilhado/contratos'
import { listar_series, obter_pipeline, type Projeto } from '@/api'
import { EstadoVazio } from '@/componentes/comum/estado_vazio'
import { CardSerie } from '@/componentes/canal/card_serie'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'

// Ignora maiúsculas e acentos.
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

export default function Series() {
  const canal_id = String(useParams().id)
  const [lista, set_lista] = useState<Projeto[]>([])
  const [etapas_por_serie, set_etapas] = useState<Record<string, Etapa[]>>({})
  const [carregando, set_carregando] = useState(true)
  const [falhou, set_falhou] = useState(false)
  const [busca, set_busca] = useState('')
  const rota_nova = `/canais/${canal_id}/series/nova`

  const carregar = useCallback(async (): Promise<void> => {
    set_carregando(true)
    set_falhou(false)
    let series: Projeto[] = []
    try {
      series = await listar_series(canal_id)
    } catch {
      set_falhou(true)
    } finally {
      set_lista(series)
      set_carregando(false)
    }
    if (series.length === 0) return
    const resultados = await Promise.allSettled(series.map((s) => obter_pipeline(s.id)))
    const mapa: Record<string, Etapa[]> = {}
    resultados.forEach((r, i) => {
      if (r.status === 'fulfilled') mapa[series[i].id] = r.value.etapas
    })
    set_etapas(mapa)
  }, [canal_id])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const filtradas = useMemo(() => {
    const termo = normalizar(busca)
    return termo ? lista.filter((s) => normalizar(s.titulo).includes(termo)) : lista
  }, [lista, busca])

  return (
    <div data-testid="aba-series" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={busca}
            onChange={(e) => set_busca(e.target.value)}
            placeholder="Buscar por título"
            aria-label="Buscar série por título"
            data-testid="busca-series"
            className="pl-9"
            disabled={carregando || falhou || lista.length === 0}
          />
        </div>
        <Link to={rota_nova} className={buttonVariants({ variant: 'default' })} data-testid="btn-nova-serie">
          <Plus aria-hidden="true" />
          Nova série
        </Link>
      </div>

      {carregando ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" data-testid="series-carregando">
          {[0, 1, 2].map((n) => (
            <div key={n} className="flex flex-col gap-4 rounded-xl border bg-card p-5">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="h-6 w-full" />
            </div>
          ))}
        </div>
      ) : falhou ? (
        <EstadoVazio
          role="alert" testid="series-erro" icone={AlertCircle} titulo="Não foi possível carregar as séries"
          texto="Verifique se o app terminou de iniciar e tente de novo."
        >
          <Button variant="outline" onClick={() => void carregar()}>
            <RotateCw aria-hidden="true" />
            Tentar de novo
          </Button>
        </EstadoVazio>
      ) : lista.length === 0 ? (
        <EstadoVazio
          testid="series-vazio" icone={Clapperboard} titulo="Nenhuma série neste canal"
          texto="Comece pela ideia da primeira série; o enredo é gerado em seguida."
        >
          <Link to={rota_nova} className={buttonVariants({ variant: 'default', size: 'lg' })} data-testid="btn-criar-primeira">
            <Plus aria-hidden="true" />
            Criar primeira série
          </Link>
        </EstadoVazio>
      ) : filtradas.length === 0 ? (
        <p data-testid="busca-sem-resultado" className="py-8 text-center text-sm text-muted-foreground">
          Nenhuma série com esse título.
        </p>
      ) : (
        <div data-testid="lista-series" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtradas.map((s) => (
            <CardSerie key={s.id} serie={s} etapas={etapas_por_serie[s.id]} />
          ))}
        </div>
      )}
    </div>
  )
}
