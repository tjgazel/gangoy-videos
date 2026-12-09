// Kanban de episódios: 6 colunas pela situação de cada episódio (coluna_do_episodio).
// O Planejado mostra só os 5 primeiros, com um "+N" que expande.
import { useMemo, useState } from 'react'
import type { Cena, EpisodioApi, EstadoRender, EstadoVoz } from '@/api'
import { COLUNAS_KANBAN, coluna_do_episodio, progresso_midia, type ColunaKanban } from '@/componentes/serie/kanban'
import { Button } from '@/components/ui/button'
import { CardEpisodioKanban } from './card_episodio_kanban'

const LIMITE_PLANEJADO = 5

interface Props {
  episodios: EpisodioApi[]
  cenas: Cena[]
  estado_render: EstadoRender | null
  estado_voz: EstadoVoz | null
  jobs_ativos: number[]
  erros: Record<number, string>
  proximo: number | null
  on_abrir: (numero: number) => void
}

export function KanbanEpisodios({ episodios, cenas, estado_render, estado_voz, jobs_ativos, erros, proximo, on_abrir }: Props) {
  const [expandido, setExpandido] = useState(false)

  const itens = useMemo(
    () =>
      episodios.map((ep) => {
        const cenas_do_ep = cenas.filter((c) => c.episodio === ep.numero)
        const ativo = jobs_ativos.includes(ep.numero)
        const coluna = coluna_do_episodio(ep, cenas_do_ep, estado_render, estado_voz, ativo)
        const videos = cenas_do_ep.filter((c) => estado_render?.cenas.find((r) => r.ordem === c.ordem)?.video).length
        return {
          ep,
          coluna,
          ativo,
          progresso: progresso_midia(cenas_do_ep, estado_render, estado_voz),
          videos: { video_prontos: videos, total: cenas_do_ep.length },
          duracao_s: cenas_do_ep.reduce((s, c) => s + (c.duracao_s ?? 0), 0) || ep.duracao_s,
          n_cenas: cenas_do_ep.length,
        }
      }),
    [episodios, cenas, estado_render, estado_voz, jobs_ativos],
  )

  const da_coluna = (id: ColunaKanban) => itens.filter((i) => i.coluna === id)
  const visiveis = (id: ColunaKanban) => {
    const todos = da_coluna(id)
    return id === 'planejado' && !expandido ? todos.slice(0, LIMITE_PLANEJADO) : todos
  }
  const planejados = da_coluna('planejado').length

  return (
    <div
      className="grid grid-cols-1 gap-3 overflow-x-auto sm:grid-cols-[repeat(6,minmax(220px,1fr))]"
      data-testid="kanban-episodios"
    >
      {COLUNAS_KANBAN.map((col) => (
        <section key={col.id} data-testid={`coluna-${col.id}`}>
          <header className="mb-2 text-sm font-medium">
            {col.titulo} <span className="text-muted-foreground">{da_coluna(col.id).length}</span>
          </header>
          <div className="flex flex-col gap-2">
            {visiveis(col.id).map((i) => (
              <CardEpisodioKanban
                key={i.ep.numero}
                episodio={i.n_cenas ? { ...i.ep, cenas: i.n_cenas } : i.ep}
                coluna={i.coluna}
                progresso={i.progresso}
                vozes_e_videos={i.videos}
                gerando={i.ativo}
                erro={erros[i.ep.numero] ?? null}
                destaque={proximo === i.ep.numero}
                duracao_s={i.duracao_s}
                on_abrir={() => on_abrir(i.ep.numero)}
              />
            ))}
            {col.id === 'planejado' && planejados > LIMITE_PLANEJADO && !expandido && (
              <Button variant="ghost" size="sm" data-testid="planejado-mais" onClick={() => setExpandido(true)}>
                +{planejados - LIMITE_PLANEJADO}
              </Button>
            )}
          </div>
        </section>
      ))}
    </div>
  )
}
