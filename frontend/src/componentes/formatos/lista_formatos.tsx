// formatos · 5.3 · Lista de formatos em dois grupos: prontos e da biblioteca.
import type { Formato } from '@compartilhado/contratos/formato'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const ROTULO_ORIGEM: Record<Formato['origem'], string> = { pronto: 'pronto', referencias: 'de referências', zero: 'do zero', copia: 'cópia' }

function Grupo({ id, titulo, formatos, aberto_id, aberto_rascunho, abrir, vazio }: {
  id: string; titulo: string; formatos: Formato[]; aberto_id: string | null; aberto_rascunho?: boolean; abrir: (id: string) => void; vazio?: string
}) {
  return (
    <section data-testid={`grupo-${id}`} className="flex flex-col gap-1">
      <h2 className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</h2>
      {formatos.length === 0 && !aberto_rascunho ? <p className="px-2 text-sm text-muted-foreground">{vazio}</p> : null}
      {formatos.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => abrir(f.id)}
          aria-pressed={aberto_id === f.id}
          className={cn('flex flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent', aberto_id === f.id && 'bg-accent')}
        >
          <span className="flex w-full items-center gap-2 text-sm font-medium">
            <span className="min-w-0 truncate">{f.nome}</span>
            <Badge variant="outline" className="ml-auto">{ROTULO_ORIGEM[f.origem]}</Badge>
          </span>
          <span className="text-xs text-muted-foreground">
            {f.dados.falas === 'dialogo' ? 'diálogo' : 'só narrador'} · {f.dados.corpo.tipo} · {f.dados.forma.ppm} ppm · {f.dados.forma.duracao_min} min
          </span>
        </button>
      ))}
    </section>
  )
}

export function ListaFormatos({ prontos, biblioteca, aberto_id, abrir }: {
  prontos: Formato[]; biblioteca: Formato[]; aberto_id: string | null; abrir: (id: string) => void
}) {
  return (
    <nav aria-label="Formatos" className="flex flex-col gap-4">
      <Grupo id="prontos" titulo="Prontos" formatos={prontos} aberto_id={aberto_id} abrir={abrir} />
      <Grupo id="biblioteca" titulo="Da biblioteca" formatos={biblioteca} aberto_id={aberto_id} abrir={abrir} vazio="Nenhum formato seu ainda. Use Novo." />
    </nav>
  )
}
