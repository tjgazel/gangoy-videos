// Card compacto de um canal na tela Início (link para /canais/<id>).
import { Link } from 'react-router'
import { ChevronRight, ListVideo } from 'lucide-react'
import { url_logo, type CanalNaLista } from '@/api'
import { num_series } from '@/componentes/canal/card_canal'
import { AvatarCanal } from '@/componentes/comum/avatar_canal'

export function CardCanalInicio({ canal }: { canal: CanalNaLista }) {
  const logo = canal.marca.logo ? url_logo(canal.id, canal.atualizado_em) : null
  return (
    <Link
      to={`/canais/${canal.id}`}
      data-testid="card-canal-inicio"
      className="group flex items-center gap-3 rounded-xl border bg-card p-3 text-card-foreground shadow-sm transition-colors duration-150 outline-none hover:border-primary/40 hover:bg-accent/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <AvatarCanal nome={canal.nome} cor={canal.marca.cor_principal} logo={logo} />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <span className="truncate text-sm leading-tight font-semibold">{canal.nome}</span>
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <ListVideo className="size-3.5" aria-hidden="true" />
          {num_series(canal.num_series)}
        </span>
      </div>
      <ChevronRight
        className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        aria-hidden="true"
      />
    </Link>
  )
}
