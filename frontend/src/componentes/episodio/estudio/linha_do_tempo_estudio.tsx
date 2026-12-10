// Linha do tempo do Estúdio: trilhas Narração, Cenas e Legenda na mesma escala e a agulha na posição do player.
// Clicar numa cena seleciona e leva o player ao início dela. Props: a linha, as cenas do episódio (para o rótulo),
// `tempo_s` (agulha), `cena_atual_id`, `selecionada_id`, `on_selecionar(item)` e `on_buscar(segundos)`.
import type { Cena } from '@/api'
import type { ItemCena, LinhaDoTempo } from '@compartilhado/contratos/linha_do_tempo'
import { TrilhaEstudio, type BlocoTrilha } from './trilha_estudio'

export interface LinhaDoTempoEstudioProps {
  linha_do_tempo: LinhaDoTempo
  cenas: Pick<Cena, 'id' | 'ordem'>[]
  tempo_s: number
  cena_atual_id: string | null
  selecionada_id: string | null
  on_selecionar: (item: ItemCena) => void
  on_buscar: (segundos: number) => void
}

export function LinhaDoTempoEstudio(p: LinhaDoTempoEstudioProps) {
  const { linha_do_tempo: linha } = p
  const ordem_de = (cena_id: string, i: number) => p.cenas.find((c) => c.id === cena_id)?.ordem ?? i + 1
  const trilha = <T extends 'narracao' | 'cenas' | 'legenda'>(tipo: T) =>
    linha.trilhas.filter((t) => t.tipo === tipo).flatMap((t) => t.itens as { id: string; cena_id: string; inicio_s: number; fim_s: number }[])
  const cenas = trilha('cenas') as ItemCena[]
  const total = linha.duracao_s > 0 ? linha.duracao_s : 1

  const blocos_cena: BlocoTrilha[] = cenas.map((c, i) => ({
    id: c.id, cena_id: c.cena_id, inicio_s: c.inicio_s, fim_s: c.fim_s,
    rotulo: `Cena ${ordem_de(c.cena_id, i)}`, testid: `bloco-cena-${ordem_de(c.cena_id, i)}`,
  }))
  const blocos_de = (tipo: 'narracao' | 'legenda', prefixo: string): BlocoTrilha[] =>
    trilha(tipo).map((i, k) => ({ id: i.id, cena_id: i.cena_id, inicio_s: i.inicio_s, fim_s: i.fim_s, rotulo: `${prefixo} ${ordem_de(i.cena_id, k)}` }))

  return (
    <section className="flex flex-col gap-1" data-testid="linha-do-tempo-estudio">
      <div className="relative flex flex-col gap-1">
        <TrilhaEstudio tipo="narracao" rotulo="Narração" duracao_s={total} blocos={blocos_de('narracao', 'Fala')} atual_id={p.cena_atual_id} on_buscar={p.on_buscar} />
        <TrilhaEstudio
          tipo="cenas" rotulo="Cenas" duracao_s={total} blocos={blocos_cena} atual_id={p.cena_atual_id}
          selecionado_id={p.selecionada_id} on_buscar={p.on_buscar}
          on_clicar_bloco={(b) => { const item = cenas.find((c) => c.id === b.id); if (item) p.on_selecionar(item) }}
        />
        <TrilhaEstudio tipo="legenda" rotulo="Legenda" duracao_s={total} blocos={blocos_de('legenda', 'Legenda')} atual_id={p.cena_atual_id} on_buscar={p.on_buscar} />
        {/* A agulha cobre só a área das trilhas (a coluna de rótulos tem 5rem + gap de 0,5rem). */}
        <div className="pointer-events-none absolute inset-y-0 start-[5.5rem] end-0">
          <div
            className="absolute inset-y-0 w-0.5 bg-destructive" data-testid="agulha"
            style={{ left: `${Math.round((Math.min(p.tempo_s, total) / total) * 100000) / 1000}%` }}
          />
        </div>
      </div>
    </section>
  )
}
