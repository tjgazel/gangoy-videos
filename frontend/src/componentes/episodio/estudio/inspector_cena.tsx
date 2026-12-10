// Inspector da cena selecionada: os mesmos campos e ações do card de edição (fala, falante, prompts, movimento,
// gerar voz/imagem/vídeo, que usam `cena/use_campos_cena` e `cena/acoes_cena`) mais o ajuste dos cortes de
// entrada e de saída, em passos de 0,5 s dentro do limite da linha do tempo.
// Props: `cena_id`, `resposta` (linha do tempo atual), `card` (props do CardCenaEdicao), `ocupado` e `on_ajustar(patch)`.
import { Button } from '@/components/ui/button'
import { DESLOCAMENTO_MAX_CORTE_S, type PatchLinhaDoTempo, type RespostaLinhaDoTempo } from '@compartilhado/contratos/linha_do_tempo'
import { CardCenaEdicao, type CardCenaEdicaoProps } from '../card_cena_edicao'

export interface InspectorCenaProps {
  cena_id: string
  resposta: RespostaLinhaDoTempo
  card: CardCenaEdicaoProps
  ocupado: boolean
  on_ajustar: (patch: PatchLinhaDoTempo) => void
}

const PASSO_S = 0.5
const fmt = (v: number) => v.toFixed(1).replace('.', ',')
const arredondar = (v: number) => Math.round(v * 100) / 100

interface CorteProps {
  rotulo: string
  atual: number
  ocupado: boolean
  on_mover: (delta: number) => void
}

function ControleCorte({ rotulo, atual, ocupado, on_mover }: CorteProps) {
  return (
    <div className="flex items-center gap-2" data-testid={`corte-${rotulo.toLowerCase().replace(/\s/g, '-')}`}>
      <span className="grow text-sm">{rotulo}: {fmt(atual)} s</span>
      {[-PASSO_S, PASSO_S].map((d) => {
        const sinal = d < 0 ? '-' : '+'
        const fora = Math.abs(arredondar(atual + d)) > DESLOCAMENTO_MAX_CORTE_S
        return (
          <Button
            key={d} type="button" size="sm" variant="secondary" disabled={ocupado || fora}
            aria-label={`${rotulo} ${sinal}${fmt(PASSO_S)} s`} onClick={() => on_mover(d)}
          >
            {sinal}{fmt(PASSO_S)} s
          </Button>
        )
      })}
    </div>
  )
}

export function InspectorCena({ cena_id, resposta, card, ocupado, on_ajustar }: InspectorCenaProps) {
  const itens = resposta.linha_do_tempo.trilhas.flatMap((t) => (t.tipo === 'cenas' ? t.itens : []))
  const i = itens.findIndex((x) => x.cena_id === cena_id)
  const anterior = i > 0 ? itens[i - 1].cena_id : null
  const seguinte = i >= 0 && i + 1 < itens.length ? itens[i + 1].cena_id : null
  const atual = (a: string, b: string) => resposta.ajustes.cortes.find((c) => c.cena_a === a && c.cena_b === b)?.deslocamento_s ?? 0
  const mover = (a: string, b: string) => (delta: number) =>
    on_ajustar({ cortes: [{ cena_a: a, cena_b: b, deslocamento_s: arredondar(atual(a, b) + delta) }] })

  return (
    <aside className="min-w-0" data-testid="inspector-cena">
      {(anterior || seguinte) && (
        <div className="mb-3 flex flex-col gap-2 rounded-lg border p-3">
          {anterior && <ControleCorte rotulo="Corte de entrada" atual={atual(anterior, cena_id)} ocupado={ocupado} on_mover={mover(anterior, cena_id)} />}
          {seguinte && <ControleCorte rotulo="Corte de saída" atual={atual(cena_id, seguinte)} ocupado={ocupado} on_mover={mover(cena_id, seguinte)} />}
        </div>
      )}
      <CardCenaEdicao key={cena_id} {...card} />
    </aside>
  )
}
