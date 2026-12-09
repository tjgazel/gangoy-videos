// Barra de ações em lote do histórico (aparece com jobs selecionados).
import { Button } from '@/components/ui/button'

interface Props {
  selecionados: number
  aplicaveis_tentar: number
  aplicaveis_descartar: number
  ocupado: boolean
  on_tentar: () => void
  on_descartar: () => void
  on_limpar: () => void
}

export function BarraLote(p: Props) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2 rounded-md border p-2" data-testid="barra-lote">
      <span className="mr-2 text-sm">
        {p.selecionados} {p.selecionados === 1 ? 'selecionado' : 'selecionados'}
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={p.aplicaveis_tentar === 0 || p.ocupado}
        data-testid="lote-tentar"
        onClick={p.on_tentar}
      >
        Tentar de novo ({p.aplicaveis_tentar})
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={p.aplicaveis_descartar === 0 || p.ocupado}
        data-testid="lote-descartar"
        onClick={p.on_descartar}
      >
        Descartar ({p.aplicaveis_descartar})
      </Button>
      <Button type="button" size="sm" variant="ghost" data-testid="lote-limpar" onClick={p.on_limpar}>
        Limpar seleção
      </Button>
    </div>
  )
}
