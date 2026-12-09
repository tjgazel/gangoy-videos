// Card de um canal na tela Canais: logo (ou iniciais na cor principal), nome, idioma, nº de séries e selo
// infantil. O card inteiro é um link para /canais/<id>.
import { Link } from 'react-router'
import { ChevronRight, Languages, ListVideo } from 'lucide-react'
import { url_logo, type CanalNaLista } from '@/api'
import { Badge } from '@/components/ui/badge'
import { nome_idioma } from '@/lib/idiomas'
import { AvatarCanal } from '@/componentes/comum/avatar_canal'

export function num_series(n: number): string {
  return n === 1 ? '1 série' : `${n} séries`
}

interface Props {
  canal: CanalNaLista
}

export function CardCanal({ canal }: Props) {
  const idioma = nome_idioma(canal.idioma)
  const logo = canal.marca.logo ? url_logo(canal.id, canal.atualizado_em) : null

  return (
    <Link
      to={`/canais/${canal.id}`}
      data-testid="card-canal"
      className="group relative flex flex-col gap-4 rounded-xl border bg-card p-5 text-card-foreground shadow-sm transition-colors duration-150 outline-none hover:border-primary/40 hover:bg-accent/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="flex items-start justify-between gap-3">
        <AvatarCanal nome={canal.nome} cor={canal.marca.cor_principal} logo={logo} className="size-14" classe_iniciais="text-lg" />
        <ChevronRight
          className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          aria-hidden="true"
        />
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <h3 className="truncate text-base leading-tight font-semibold">{canal.nome}</h3>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Languages className="size-3.5" aria-hidden="true" />
            {idioma}
          </span>
          <span className="inline-flex items-center gap-1">
            <ListVideo className="size-3.5" aria-hidden="true" />
            {num_series(canal.num_series)}
          </span>
        </div>
      </div>

      {canal.feito_para_criancas && (
        <Badge variant="secondary" className="mt-auto">
          Feito para crianças
        </Badge>
      )}
    </Link>
  )
}
