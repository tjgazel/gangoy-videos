// Ficha de um vídeo estudado: painel recolhível com medidos, descritos, lições e quadros.
// O conteúdo fica montado mesmo fechado (equivale ao `eager` do original).
import { Info } from 'lucide-react'
import type { FichaVideo, VideoReferencia } from '@compartilhado/contratos/referencias'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { SecaoRecolhivel } from '@/componentes/comum/secao_recolhivel'
import { NarradorFicha } from './narrador_ficha'
import { marco, mmss, num, opcional, palavras, pct, sim_nao } from './formatacao'

function descritos(f: FichaVideo): { rotulo: string; valor: string }[] {
  const d = f.descritos
  return [
    { rotulo: 'Estilo visual', valor: d.estilo_visual },
    { rotulo: 'Personagem fixo', valor: sim_nao(d.personagem_fixo) },
    { rotulo: 'Texto na tela', valor: d.texto_na_tela },
    { rotulo: 'Paleta', valor: d.paleta },
    { rotulo: 'Estrutura', valor: d.estrutura },
    { rotulo: 'Gancho', valor: marco(d.gancho) },
    { rotulo: 'Primeira virada', valor: marco(d.primeira_virada) },
    { rotulo: 'Tom', valor: d.tom },
    { rotulo: 'Transições', valor: d.transicoes },
  ]
}

interface Props {
  video: VideoReferencia
  ficha: FichaVideo
  url_quadro: (arquivo: string) => string
  alt_quadro: (i: number) => string
  on_ampliar: (quadro: { src: string; alt: string }) => void
}

export function FichaVideoPainel({ video, ficha, url_quadro, alt_quadro, on_ampliar }: Props) {
  const m = ficha.medidos
  return (
    <SecaoRecolhivel titulo={video.titulo} forcar_montagem testid="ficha-video" className_conteudo="space-y-3">
        <div>
          <div className="mb-1 text-sm font-medium">Medidos</div>
          <div className="flex flex-wrap gap-4 text-sm">
            <span><strong>Duração:</strong> {mmss(m.duracao_s)}</span>
            <span><strong>Planos:</strong> {m.planos}</span>
            <span><strong>Plano médio:</strong> {num(m.duracao_media_plano_s)} s</span>
            <span><strong>Cortes/min:</strong> {num(m.cortes_por_minuto)}</span>
            <span><strong>Palavras/min:</strong> {palavras(ficha)}</span>
            <span><strong>Idioma:</strong> {m.idioma ?? '—'}</span>
            <span><strong>LUFS:</strong> {opcional(m.lufs)}</span>
            <span><strong>Silêncio:</strong> {pct(m.silencio_percentual)}</span>
            <span><strong>Trilha:</strong> {pct(m.trilha_percentual)}</span>
          </div>
        </div>
        <NarradorFicha narrador={ficha.narrador} />
        <div>
          <div className="mb-1 text-sm font-medium">Descritos</div>
          <dl className="text-sm">
            {descritos(ficha).map((d) => (
              <div key={d.rotulo}><strong>{d.rotulo}:</strong> {d.valor}</div>
            ))}
          </dl>
        </div>
        <div>
          <div className="text-sm font-medium">Lições</div>
          <ol className="ml-5 list-decimal text-sm">
            {ficha.licoes.map((l, i) => <li key={i}>{l}</li>)}
          </ol>
        </div>
        <Alert variant="info">
          <Info />
          <AlertTitle>Como reproduzir no gangoy</AlertTitle>
          <AlertDescription>{ficha.como_reproduzir}</AlertDescription>
        </Alert>
        {ficha.quadros.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {ficha.quadros.map((q, i) => (
              <button
                key={q}
                type="button"
                className="cursor-zoom-in leading-none"
                data-testid="quadro-ficha"
                onClick={() => on_ampliar({ src: url_quadro(q), alt: alt_quadro(i) })}
              >
                <img src={url_quadro(q)} alt={alt_quadro(i)} loading="lazy" width={160} className="h-auto rounded" />
              </button>
            ))}
          </div>
        )}
    </SecaoRecolhivel>
  )
}
