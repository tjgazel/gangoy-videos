// Player central do Estúdio: toca a linha do tempo com a composição Remotion (cenas, narração e legenda palavra a palavra)
// e tem play/pausa, cena anterior e seguinte e "Cena N de M" pela cena sob a agulha.
// Props: `projeto_id`, `linha_do_tempo`, `versao` (invalida o cache da mídia) e `p` (controle de `use_player_estudio`).
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useMemo } from 'react'
import { Player } from '@remotion/player'
import { Button } from '@/components/ui/button'
import { Episodio, metadados_episodio } from '@compartilhado/video/episodio'
import type { LinhaDoTempo } from '@compartilhado/contratos/linha_do_tempo'
import type { ControlePlayer } from './use_player_estudio'
import { urls_da_linha } from './urls_linha_do_tempo'

export interface PlayerEstudioProps {
  projeto_id: string
  linha_do_tempo: LinhaDoTempo
  versao?: number | string | null
  p: ControlePlayer
}

export function PlayerEstudio({ projeto_id, linha_do_tempo: linha, versao, p }: PlayerEstudioProps) {
  const m = metadados_episodio(linha)
  const props = useMemo(() => ({ linha_do_tempo: linha, urls: urls_da_linha(projeto_id, linha, versao) }), [projeto_id, linha, versao])
  const total = p.cenas.length

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-lg border bg-black" data-testid="player-estudio">
      <Player
        ref={p.player_ref}
        component={Episodio}
        inputProps={props}
        durationInFrames={Math.max(1, m.durationInFrames)}
        fps={m.fps}
        compositionWidth={m.width}
        compositionHeight={m.height}
        clickToPlay={false}
        acknowledgeRemotionLicense
        // Altura limitada para o player e as trilhas caberem juntos na tela; o Player encaixa o quadro (faixas pretas).
        style={{ width: '100%', aspectRatio: `${m.width} / ${m.height}`, maxHeight: '52vh' }}
      />
      <div className="flex items-center justify-center gap-2 bg-card p-2 text-card-foreground">
        <Button variant="ghost" size="icon" aria-label="Cena anterior" disabled={p.indice <= 0} onClick={p.anterior}>
          <SkipBack />
        </Button>
        <Button variant="ghost" size="icon" aria-label={p.tocando ? 'Pausar' : 'Tocar'} onClick={p.alternar}>
          {p.tocando ? <Pause /> : <Play />}
        </Button>
        <Button variant="ghost" size="icon" aria-label="Cena seguinte" disabled={p.indice + 1 >= total} onClick={p.seguinte}>
          <SkipForward />
        </Button>
        <span className="text-sm" data-testid="posicao-cena">
          Cena {total ? p.indice + 1 : 0} de {total}
        </span>
      </div>
    </div>
  )
}
