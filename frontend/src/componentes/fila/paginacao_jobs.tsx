// Paginação numerada do histórico (só aparece com mais de uma página).
import { Button } from '@/components/ui/button'

interface Props {
  pagina: number
  paginas: number
  on_ir: (pagina: number) => void
}

export function PaginacaoJobs({ pagina, paginas, on_ir }: Props) {
  if (paginas <= 1) return null
  return (
    <nav aria-label="Paginação" className="mt-3 flex flex-wrap justify-center gap-1" data-testid="paginacao">
      {Array.from({ length: paginas }, (_, i) => i + 1).map((n) => (
        <Button
          key={n}
          type="button"
          size="sm"
          variant={n === pagina ? 'default' : 'outline'}
          aria-label={`Página ${n}`}
          aria-current={n === pagina ? 'page' : undefined}
          data-testid={`pagina-${n}`}
          onClick={() => on_ir(n)}
        >
          {n}
        </Button>
      ))}
    </nav>
  )
}
