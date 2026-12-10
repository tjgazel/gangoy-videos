// Cabeçalho da tela do canal: faixa com as cores da marca, avatar, nome na fonte dos títulos, idioma e selo infantil.
import { Languages } from 'lucide-react'
import { url_logo, type CanalDetalhado } from '@/api'
import { familia_fonte } from '@compartilhado/video/familia_fonte'
import { Badge } from '@/components/ui/badge'
import { AvatarCanal } from '@/componentes/comum/avatar_canal'
import { nome_idioma } from '@/lib/idiomas'

export function CabecalhoCanal({ canal }: { canal: CanalDetalhado }) {
  return (
    <header data-testid="cabecalho-canal" className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm">
      <div
        data-testid="faixa-canal"
        className="h-1.5 w-full"
        style={{ background: `linear-gradient(90deg, ${canal.marca.cor_principal}, ${canal.marca.cor_destaque})` }}
      />
      <div className="flex flex-wrap items-center gap-5 p-6">
        <AvatarCanal
          nome={canal.nome} cor={canal.marca.cor_principal} className="size-20 rounded-xl" classe_iniciais="text-2xl"
          logo={canal.marca.logo ? url_logo(canal.id, canal.atualizado_em) : null}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h1
            data-testid="nome-canal"
            className="truncate text-3xl leading-tight tracking-tight"
            style={{ fontFamily: familia_fonte(canal.marca.fonte_titulos) }}
          >
            {canal.nome}
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Languages className="size-4" aria-hidden="true" />
              {nome_idioma(canal.idioma)}
            </span>
            {canal.feito_para_criancas && <Badge variant="secondary">Feito para crianças</Badge>}
          </div>
        </div>
      </div>
    </header>
  )
}
