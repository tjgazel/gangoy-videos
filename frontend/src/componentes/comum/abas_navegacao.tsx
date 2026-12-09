// Faixa de abas que navegam por rota (links com borda inferior). A aba ativa sai da URL, ou da chave `ativa`
// quando a aba é escolhida por outro critério (ex.: último segmento da rota). Com `como_abas`, usa a semântica
// ARIA de abas (tablist/tab/aria-selected) em vez de navegação com aria-current.
import { Link, useLocation } from 'react-router'
import { cn } from '@/lib/utils'

export interface ItemAba {
  chave: string
  to: string
  rotulo: string
  testid?: string
}

export interface AbasNavegacaoProps {
  rotulo: string
  abas: readonly ItemAba[]
  ativa?: string
  como_abas?: boolean
  className?: string
}

export function AbasNavegacao(p: AbasNavegacaoProps) {
  const caminho = useLocation().pathname
  const ativa = (a: ItemAba) => (p.ativa !== undefined ? p.ativa === a.chave : caminho === a.to || caminho.startsWith(`${a.to}/`))

  return (
    <nav
      role={p.como_abas ? 'tablist' : undefined}
      aria-label={p.rotulo}
      className={cn('flex gap-1 overflow-x-auto overflow-y-hidden border-b', p.className)}
    >
      {p.abas.map((a) => (
        <Link
          key={a.chave}
          to={a.to}
          data-testid={a.testid}
          role={p.como_abas ? 'tab' : undefined}
          aria-selected={p.como_abas ? ativa(a) : undefined}
          aria-current={!p.como_abas && ativa(a) ? 'page' : undefined}
          className={cn(
            '-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
            ativa(a) ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {a.rotulo}
        </Link>
      ))}
    </nav>
  )
}
