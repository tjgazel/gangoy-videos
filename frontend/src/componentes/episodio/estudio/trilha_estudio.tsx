// Uma trilha da linha do tempo do Estúdio: rótulo à esquerda e, ao lado, os blocos posicionados em % da duração total
// (mesma escala em todas as trilhas). Clicar fora dos blocos busca o instante clicado.
// Props: `tipo`, `rotulo`, `duracao_s`, `blocos`, `selecionado_id`, `atual_id`, `on_clicar_bloco`, `on_buscar`.
import { cn } from '@/lib/utils'

export interface BlocoTrilha {
  id: string
  /** Chave de seleção (cena do bloco). */
  cena_id: string
  inicio_s: number
  fim_s: number
  rotulo: string
  testid?: string
}

export interface TrilhaEstudioProps {
  tipo: 'narracao' | 'cenas' | 'legenda'
  rotulo: string
  duracao_s: number
  blocos: BlocoTrilha[]
  selecionado_id?: string | null
  atual_id?: string | null
  on_clicar_bloco?: (bloco: BlocoTrilha) => void
  on_buscar: (segundos: number) => void
}

const pct = (v: number, total: number) => `${Math.round((v / total) * 100000) / 1000}%`

export function TrilhaEstudio(p: TrilhaEstudioProps) {
  const total = p.duracao_s > 0 ? p.duracao_s : 1
  const COR = { narracao: 'bg-info/25 border-info/50', cenas: 'bg-primary/25 border-primary/50', legenda: 'bg-sucesso/25 border-sucesso/50' }

  return (
    <div className="flex items-stretch gap-2" data-testid={`trilha-${p.tipo}`}>
      <span className="w-20 shrink-0 self-center text-xs text-muted-foreground">{p.rotulo}</span>
      <div
        className="relative h-10 grow rounded bg-muted/40"
        data-testid={`area-trilha-${p.tipo}`}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          if (r.width > 0) p.on_buscar(Math.min(total, Math.max(0, ((e.clientX - r.left) / r.width) * total)))
        }}
      >
        {p.blocos.map((b) => (
          <button
            key={b.id}
            type="button"
            data-testid={b.testid}
            data-atual={p.atual_id === b.cena_id}
            aria-pressed={p.selecionado_id === b.cena_id}
            className={cn(
              'absolute inset-y-1 overflow-hidden whitespace-nowrap rounded border px-1 text-start text-xs',
              COR[p.tipo],
              p.atual_id === b.cena_id && 'ring-2 ring-progresso',
              p.selecionado_id === b.cena_id && 'border-primary bg-primary/40',
              !p.on_clicar_bloco && 'pointer-events-none',
            )}
            style={{ left: pct(b.inicio_s, total), width: pct(b.fim_s - b.inicio_s, total) }}
            onClick={(e) => {
              e.stopPropagation()
              p.on_clicar_bloco?.(b)
            }}
          >
            {b.rotulo}
          </button>
        ))}
      </div>
    </div>
  )
}
