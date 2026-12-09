// Um fato do documento: marcar, página, importância, travado em episódio, mover e juntar.
import { ArrowDown, ArrowUp, GitMerge, Lock } from 'lucide-react'
import type { FatoDocumento } from '@/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'

const IMPORTANCIA: Record<FatoDocumento['importancia'], { texto: string; classe: string }> = {
  essencial: { texto: 'Essencial', classe: 'bg-primary/15 text-primary' },
  relevante: { texto: 'Relevante', classe: 'bg-info/15 text-info' },
  detalhe: { texto: 'Detalhe', classe: 'bg-muted text-muted-foreground' },
}

interface Props {
  fato: FatoDocumento
  indice: number
  ocupado: boolean
  pode_subir: boolean
  pode_descer: boolean
  pode_juntar: boolean
  on_marcar: (selecionado: boolean) => void
  on_subir: () => void
  on_descer: () => void
  on_juntar: () => void
}

export function ItemFato({ fato: f, indice, ocupado, pode_subir, pode_descer, pode_juntar, on_marcar, on_subir, on_descer, on_juntar }: Props) {
  const imp = IMPORTANCIA[f.importancia]
  return (
    <Card className="flex-row items-start gap-2 p-2" data-testid="fato">
      <Checkbox
        checked={f.selecionado}
        disabled={f.travado || ocupado}
        aria-label={`Marcar fato ${indice + 1}`}
        data-testid="marcar-fato"
        className="mt-1"
        onCheckedChange={(v) => on_marcar(v === true)}
      />
      <div className="grow">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">p. {f.pagina}</span>
          <Badge variant="ghost" className={imp.classe}>{imp.texto}</Badge>
          {f.travado && (
            <Badge variant="secondary" data-testid="fato-travado">
              <Lock /> no episódio {f.episodio}
            </Badge>
          )}
        </div>
        <div className="text-sm">{f.texto}</div>
      </div>
      {!f.travado && (
        <div className="flex items-center">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Subir fato" data-testid="subir-fato" disabled={ocupado || !pode_subir} onClick={on_subir}>
            <ArrowUp />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Descer fato" data-testid="descer-fato" disabled={ocupado || !pode_descer} onClick={on_descer}>
            <ArrowDown />
          </Button>
          {pode_juntar && (
            <Button type="button" variant="ghost" size="sm" data-testid="juntar-fato" disabled={ocupado} onClick={on_juntar}>
              <GitMerge /> Juntar com o próximo
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}
