// Filtro por situação do histórico: botões alternáveis (um só ativo, "Todos" por padrão).
import { Button } from '@/components/ui/button'

export const FILTROS = [
  { valor: '', texto: 'Todos' },
  { valor: 'pendente', texto: 'Pendente' },
  { valor: 'executando', texto: 'Executando' },
  { valor: 'concluido', texto: 'Concluído' },
  { valor: 'erro', texto: 'Erro' },
  { valor: 'interrompido', texto: 'Interrompido' },
]

export function valor_de_filtro(s: string | null): string {
  const v = s ?? ''
  return FILTROS.some((f) => f.valor === v) ? v : ''
}

interface Props {
  filtro: string
  on_escolher: (valor: string) => void
}

export function FiltroJobs({ filtro, on_escolher }: Props) {
  return (
    <div role="group" aria-label="Filtrar por situação" className="flex flex-wrap gap-2">
      {FILTROS.map((f) => (
        <Button
          key={f.valor}
          type="button"
          size="sm"
          variant={filtro === f.valor ? 'secondary' : 'outline'}
          aria-pressed={filtro === f.valor}
          data-testid={`filtro-${f.valor || 'todos'}`}
          onClick={() => on_escolher(f.valor)}
        >
          {f.texto}
        </Button>
      ))}
    </div>
  )
}
