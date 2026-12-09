// Card de episódio no kanban (apresentação): título, páginas, cenas · duração, progresso do passo atual,
// selos de "Gerando" e "Erro". O card inteiro é clicável e chama `on_abrir`.
import { TriangleAlert } from 'lucide-react'
import type { EpisodioApi } from '@/api'
import type { ColunaKanban } from '@/componentes/serie/kanban'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface Props {
  episodio: EpisodioApi
  coluna: ColunaKanban
  progresso: { voz_prontas: number; voz_total: number; imagens_prontas: number; total: number }
  vozes_e_videos?: { video_prontos: number; total: number }
  gerando: boolean
  erro: string | null
  destaque: boolean
  duracao_s: number
  on_abrir: () => void
}

function formatar_duracao(duracao_s: number): string {
  const s = Math.max(0, Math.round(duracao_s))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function texto_do_passo({ coluna, progresso, vozes_e_videos, episodio }: Props): string | null {
  if (coluna === 'midia') {
    return `voz ${progresso.voz_prontas}/${progresso.voz_total} · imagem ${progresso.imagens_prontas}/${progresso.total}`
  }
  if (coluna === 'video') return vozes_e_videos ? `vídeo ${vozes_e_videos.video_prontos}/${vozes_e_videos.total}` : null
  if (coluna === 'final') return episodio.final.existe ? 'vídeo final desatualizado' : 'vídeo final pendente'
  return null
}

export function CardEpisodioKanban(props: Props) {
  const { episodio, gerando, erro, destaque, duracao_s, on_abrir } = props
  const p = episodio.paginas
  const paginas = p ? (p.includes('–') ? `Páginas ${p}` : `Página ${p}`) : null
  const passo = texto_do_passo(props)
  const termos = episodio.termos_sem_fonte ?? 0

  return (
    <Card
      role="button"
      tabIndex={0}
      data-testid={`card-episodio-${episodio.numero}`}
      onClick={on_abrir}
      onKeyDown={(e) => {
        if (e.key === 'Enter') on_abrir()
      }}
      className={cn(
        'cursor-pointer gap-0 rounded-lg p-3 shadow-none',
        destaque && 'card-ep--destaque border-2 border-primary',
      )}
    >
      <div className="text-sm font-medium">
        {episodio.numero} · {episodio.titulo}
      </div>
      {paginas && <div className="text-xs text-muted-foreground">{paginas}</div>}
      <div className="text-xs text-muted-foreground">
        {episodio.cenas} cenas · {formatar_duracao(duracao_s)}
      </div>
      {passo && <div className="mt-1 text-xs">{passo}</div>}
      {termos > 0 && (
        <div className="mt-1 flex items-center gap-1 text-xs text-aviso" data-testid="aviso-termos-sem-fonte">
          <TriangleAlert className="size-3.5" aria-hidden="true" />
          {termos} termo(s) sem fonte no documento
        </div>
      )}
      {(gerando || erro) && (
        <div className="mt-1 flex flex-wrap gap-1">
          {gerando && <Badge className="rounded-sm">Gerando</Badge>}
          {erro && <Badge variant="destructive" className="rounded-sm">Erro</Badge>}
        </div>
      )}
      {erro && <div className="mt-1 text-xs text-destructive">{erro}</div>}
    </Card>
  )
}
