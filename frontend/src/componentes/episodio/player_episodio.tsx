// Player do episódio: toca as cenas em sequência (vídeo mudo ou imagem + voz + legenda).
// Avança quando o áudio termina; sem áudio, quando o vídeo termina; sem os dois, pelo timer de `duracao_s`.
// Cena sem vídeo e sem imagem vira uma tela escura "Cena N ainda não gerada" pela duração da cena.
// Props: `projeto_id`, `n` (número do episódio) e `on_fechar` (botão "Fechar"; quem abre o player decide).
// Ao desmontar, o timer é cancelado.
import { Loader2, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { use_player_episodio } from './use_player_episodio'

export interface PlayerEpisodioProps {
  projeto_id: string
  n: number
  on_fechar: () => void
}

export function PlayerEpisodio({ projeto_id, n, on_fechar }: PlayerEpisodioProps) {
  const {
    carregando, erro, indice, tocando, cena, total, sem_midia, legenda_atual,
    el_video, el_audio, ir_para, alternar, ao_tempo, video_terminou, seguinte,
  } = use_player_episodio(projeto_id, n)

  return (
    <div className="flex h-full flex-col bg-black" data-testid="player-episodio">
      <div className="relative flex min-h-0 grow items-center justify-center">
        {carregando ? (
          <Loader2 className="size-6 animate-spin text-white" aria-label="Carregando" />
        ) : erro ? (
          <p className="text-destructive" data-testid="player-erro">
            {erro}
          </p>
        ) : !cena ? (
          <p className="text-white" data-testid="player-vazio">
            Episódio sem cenas.
          </p>
        ) : (
          <>
            {sem_midia ? (
              <div className="flex size-full items-center justify-center text-white" data-testid="player-nao-gerada">
                Cena {cena.ordem} ainda não gerada
              </div>
            ) : cena.video_url ? (
              <video
                key={`v${indice}`}
                ref={el_video}
                src={cena.video_url}
                poster={cena.imagem_url ?? undefined}
                muted
                className="size-full object-contain"
                data-testid="player-video"
                onTimeUpdate={ao_tempo}
                onEnded={video_terminou}
              />
            ) : (
              <img src={cena.imagem_url ?? undefined} alt="Imagem da cena" className="size-full object-contain" data-testid="player-imagem" />
            )}
            {cena.audio_url && (
              <audio
                key={`a${indice}`}
                ref={el_audio}
                src={cena.audio_url}
                className="hidden"
                data-testid="player-audio"
                onTimeUpdate={ao_tempo}
                onEnded={seguinte}
              />
            )}
            {legenda_atual && (
              <div
                className="absolute inset-x-[8%] bottom-[8%] whitespace-pre-line rounded bg-black/60 px-2 py-1 text-center text-white"
                data-testid="player-legenda"
              >
                {legenda_atual}
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex items-center justify-center gap-2 bg-card p-2 text-card-foreground">
        <Button variant="ghost" size="icon" aria-label="Cena anterior" disabled={indice <= 0} data-testid="player-anterior" onClick={() => ir_para(indice - 1)}>
          <SkipBack />
        </Button>
        <Button variant="ghost" size="icon" aria-label={tocando ? 'Pausar' : 'Tocar'} data-testid="player-play" onClick={alternar}>
          {tocando ? <Pause /> : <Play />}
        </Button>
        <Button variant="ghost" size="icon" aria-label="Cena seguinte" disabled={indice + 1 >= total} data-testid="player-seguinte" onClick={() => ir_para(indice + 1)}>
          <SkipForward />
        </Button>
        <span className="text-sm" data-testid="player-posicao">
          Cena {total ? indice + 1 : 0} de {total}
        </span>
        <span className="grow" />
        <Button variant="ghost" data-testid="player-fechar" onClick={on_fechar}>
          Fechar
        </Button>
      </div>
    </div>
  )
}
