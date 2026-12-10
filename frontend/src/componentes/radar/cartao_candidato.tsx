// Candidato do ranking do Radar: nome, inscritos, nota com variação, idade, thumbnails, triagem com
// motivo, selo "dados parciais", link do canal (navegador externo) e as ações Salvar, Descartar,
// Avaliar e Estudar. Depois de estudado mostra "Em estudo" e o link para a Biblioteca.
import { ExternalLink, Loader2 } from 'lucide-react'
import { Link } from 'react-router'
import type { CandidatoDetalhado, Triagem } from '@compartilhado/contratos/radar'
import { url_thumbnail_radar } from '@/api'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const NOME_VEREDITO: Record<Triagem['veredito'], string> = { sim: 'É dark', nao: 'Não é dark', incerto: 'Incerto' }
const MS_DIA = 86_400_000

export function formatar_inscritos(n: number | null): string {
  if (n === null) return 'inscritos ocultos'
  return `${new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(n)} inscritos`
}

// "3 meses", "2 anos"; sem data, null.
export function idade_do_canal(criado: string | null, agora = Date.now()): string | null {
  if (!criado) return null
  const dias = Math.max(0, Math.floor((agora - new Date(criado).getTime()) / MS_DIA))
  if (dias < 30) return dias === 1 ? '1 dia' : `${dias} dias`
  if (dias < 365) { const m = Math.floor(dias / 30); return m === 1 ? '1 mês' : `${m} meses` }
  const a = Math.floor(dias / 365)
  return a === 1 ? '1 ano' : `${a} anos`
}

function variacao_de(delta: number | null): string | null {
  if (delta === null || delta === 0) return null
  return delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`
}

interface Props {
  candidato: CandidatoDetalhado
  em_triagem: boolean
  em_estudo: boolean
  on_estado: (estado: 'salvo' | 'descartado') => void
  on_avaliar: () => void
  on_estudar: () => void
}

export function CartaoCandidato({ candidato: c, em_triagem, em_estudo, on_estado, on_avaliar, on_estudar }: Props) {
  const variacao = variacao_de(c.variacao.nota)
  const idade = idade_do_canal(c.criado_no_youtube)
  const estudado = c.estado === 'referencia' || em_estudo
  return (
    <li data-testid={`candidato-${c.id}`} className={cn('grid content-start gap-3 rounded-lg border p-4', c.estado === 'descartado' && 'opacity-60')}>
      <div className="flex flex-wrap items-center gap-2">
        <a href={c.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir canal ${c.nome} no navegador`} className="inline-flex items-center gap-1 font-medium hover:underline">
          {c.nome}
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
        <span className="text-sm text-muted-foreground">{formatar_inscritos(c.inscritos)}</span>
        {idade && <span className="text-sm text-muted-foreground">{idade} de canal</span>}
        <Badge variant="secondary" aria-label="Nota">
          {c.nota === null ? 'Sem nota' : `Nota ${c.nota}`}
          {variacao && <span aria-label="Variação da nota"> {variacao}</span>}
        </Badge>
        {c.parcial && <Badge variant="outline">dados parciais</Badge>}
        {c.estado === 'salvo' && <Badge>Salvo</Badge>}
        {c.estado === 'descartado' && <Badge variant="outline">Descartado</Badge>}
      </div>
      {c.thumbnails.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {c.thumbnails.map((t, i) => (
            <img key={t} src={url_thumbnail_radar(t)} alt={`Vídeo ${i + 1} de ${c.nome}`} loading="lazy" className="aspect-video w-full rounded bg-muted object-cover" />
          ))}
        </div>
      )}
      {em_triagem ? (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Loader2 className="size-3.5 animate-spin" aria-hidden /> Triando…</p>
      ) : c.triagem ? (
        <p className="text-sm"><strong>{NOME_VEREDITO[c.triagem.veredito]}.</strong> {c.triagem.motivo}</p>
      ) : (
        <p className="text-sm text-muted-foreground">Sem triagem.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {estudado ? (
          <>
            <Badge>Em estudo</Badge>
            <Link to="/descobrir/biblioteca" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Ver na Biblioteca</Link>
          </>
        ) : (
          <>
            <Button type="button" size="sm" variant="outline" disabled={c.estado === 'salvo'} onClick={() => on_estado('salvo')}>Salvar</Button>
            <Button type="button" size="sm" variant="outline" disabled={c.estado === 'descartado'} onClick={() => on_estado('descartado')}>Descartar</Button>
            <Button type="button" size="sm" onClick={on_estudar}>Estudar</Button>
          </>
        )}
        <Button type="button" size="sm" variant="ghost" disabled={em_triagem} onClick={on_avaliar}>Avaliar</Button>
      </div>
    </li>
  )
}
