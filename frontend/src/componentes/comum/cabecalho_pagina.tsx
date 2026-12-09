// Cabeçalho padrão das telas: título (h1), subtítulo opcional e ações à direita.
import type { ReactNode } from 'react'

interface Props {
  titulo: string
  subtitulo?: string
  /** Slot `acoes` do original. */
  acoes?: ReactNode
}

export function CabecalhoPagina({ titulo, subtitulo, acoes }: Props) {
  return (
    <header className="mb-6 flex flex-wrap items-center gap-4" data-testid="cabecalho-pagina">
      <div className="grow">
        <h1 className="text-2xl font-semibold">{titulo}</h1>
        {subtitulo && <p className="mt-1 text-sm text-muted-foreground">{subtitulo}</p>}
      </div>
      <div className="flex items-center gap-2">{acoes}</div>
    </header>
  )
}
