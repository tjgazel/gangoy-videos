// Tela Início: saudação, canais (cards compactos), as 6 séries atualizadas mais recentemente (com o canal de
// cada uma) e os jobs em execução ou na fila (store `fila`, que o dock mantém ao vivo pela SSE).
// Sem canais, o estado vazio leva a /canais?novo=1.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useShallow } from 'zustand/react/shallow'
import { Plus, Tv } from 'lucide-react'
import { listar_projetos, type Projeto } from '@/api'
import { EstadoVazio } from '@/componentes/comum/estado_vazio'
import { CardCanalInicio } from '@/componentes/inicio/card_canal_inicio'
import { ErroSecao } from '@/componentes/inicio/erro_secao'
import { ItemJob } from '@/componentes/inicio/item_job'
import { SeriesRecentes } from '@/componentes/inicio/series_recentes'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCanaisStore } from '@/stores/canais'
import { ativos, pendentes, useFilaStore } from '@/stores/fila'

function saudacao(): string {
  const hora = new Date().getHours()
  if (hora < 12) return 'Bom dia'
  if (hora < 18) return 'Boa tarde'
  return 'Boa noite'
}

const CLASSE_TITULO = 'text-xs font-semibold tracking-wider text-muted-foreground uppercase'
const CLASSE_LINK = 'text-xs text-muted-foreground transition-colors hover:text-foreground'

export default function Inicio() {
  const lista = useCanaisStore((s) => s.lista)
  const erro_canais = useCanaisStore((s) => s.erro)
  const carregar_canais = useCanaisStore((s) => s.carregar_lista)
  const carregar_fila = useFilaStore((s) => s.carregar)
  const jobs_fila = useFilaStore(useShallow((s) => [...ativos(s), ...pendentes(s)])) // executando primeiro
  const navigate = useNavigate()

  const [carregou, setCarregou] = useState(false)
  const [projetos, setProjetos] = useState<Projeto[]>([])
  const [erro_series, setErroSeries] = useState<string | null>(null)

  const carregar_series = useCallback(async (): Promise<void> => {
    setErroSeries(null)
    try {
      setProjetos(await listar_projetos())
    } catch (e) {
      setErroSeries(e instanceof Error ? e.message : 'Erro ao carregar as séries.')
    }
  }, [])

  useEffect(() => {
    void Promise.all([carregar_canais(), carregar_series(), carregar_fila()]).then(() => setCarregou(true))
  }, [carregar_canais, carregar_series, carregar_fila])

  // As 6 séries atualizadas mais recentemente, de todos os canais.
  const recentes = useMemo(
    () => [...projetos].sort((a, b) => b.atualizado_em - a.atualizado_em).slice(0, 6),
    [projetos],
  )
  const sem_canais = carregou && !erro_canais && lista.length === 0

  return (
    <div className="estudio mx-auto flex w-full max-w-7xl flex-col gap-8 p-6 md:p-8" data-testid="tela-inicio">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Início</h1>
        <p className="text-sm text-muted-foreground">
          {saudacao()}! Veja seus canais, as séries recentes e o que está na fila.
        </p>
      </header>

      {!carregou ? (
        <div className="flex flex-col gap-8" aria-busy="true">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
          <div className="grid gap-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12 rounded-lg" />
            ))}
          </div>
        </div>
      ) : sem_canais ? (
        <EstadoVazio
          testid="inicio-vazio" icone={Tv} titulo="Comece pelo seu primeiro canal"
          texto="Um canal por público. Dentro dele, cada série vira uma playlist no YouTube."
        >
          <Button data-testid="criar-primeiro-canal" onClick={() => void navigate({ pathname: '/canais', search: '?novo=1' })}>
            <Plus aria-hidden="true" />
            Criar primeiro canal
          </Button>
        </EstadoVazio>
      ) : (
        <>
          <section className="flex flex-col gap-3" aria-labelledby="titulo-canais">
            <div className="flex items-center justify-between gap-3">
              <h2 id="titulo-canais" className={CLASSE_TITULO}>
                Canais
              </h2>
              <Link to="/canais" data-testid="ver-todos-canais" className={CLASSE_LINK}>
                Ver todos
              </Link>
            </div>
            {erro_canais ? (
              <ErroSecao mensagem={erro_canais} on_tentar={() => void carregar_canais()} />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {lista.map((canal) => (
                  <CardCanalInicio key={canal.id} canal={canal} />
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-3" aria-labelledby="titulo-series">
            <h2 id="titulo-series" className={CLASSE_TITULO}>
              Séries recentes
            </h2>
            {erro_series ? (
              <ErroSecao mensagem={erro_series} on_tentar={() => void carregar_series()} />
            ) : (
              <SeriesRecentes recentes={recentes} />
            )}
          </section>
        </>
      )}

      {/* Na fila (vale também sem canais: estudos de referência rodam fora de canal) */}
      {carregou && (
        <section className="flex flex-col gap-3" aria-labelledby="titulo-fila">
          <div className="flex items-center justify-between gap-3">
            <h2 id="titulo-fila" className={CLASSE_TITULO}>
              Na fila
            </h2>
            <Link to="/fila" data-testid="abrir-fila" className={CLASSE_LINK}>
              Abrir fila
            </Link>
          </div>
          {jobs_fila.length === 0 ? (
            <p className="rounded-xl border border-dashed px-4 py-6 text-sm text-muted-foreground">Nada na fila</p>
          ) : (
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {jobs_fila.map((j) => (
                <ItemJob key={j.id} job={j} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
