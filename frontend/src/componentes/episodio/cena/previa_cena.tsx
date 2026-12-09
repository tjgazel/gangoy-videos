// Prévia combinada de uma cena: vídeo (ou imagem) + áudio da voz tocando juntos, com a legenda por cima.
import { useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import type { PreviaCena } from '@/api'
import { legenda_no_tempo } from '@/componentes/episodio/legenda'
import { Button } from '@/components/ui/button'

export interface PreviaCenaPlayerProps {
  previa: PreviaCena
  /** Fala inteira, mostrada como legenda quando a prévia não tem áudio ou legendas. */
  fala?: string | null
}

export function PreviaCenaPlayer({ previa, fala }: PreviaCenaPlayerProps) {
  const el_video = useRef<HTMLVideoElement>(null)
  const el_audio = useRef<HTMLAudioElement>(null)
  const [tocando, set_tocando] = useState(false)
  const [tempo, set_tempo] = useState(0)
  const tem_audio = !!previa.audio_url
  const legenda = !tem_audio || !previa.legendas.length ? (fala ?? '') : legenda_no_tempo(previa.legendas, tempo)

  function ao_tempo(origem: 'audio' | 'video') {
    const el = origem === 'audio' ? el_audio.current : el_video.current
    if (el && (origem === 'audio') === tem_audio) set_tempo(el.currentTime)
  }
  function alternar() {
    const v = el_video.current
    const a = el_audio.current
    if (tocando) {
      v?.pause()
      a?.pause()
      set_tocando(false)
      return
    }
    if (v && a) v.currentTime = a.currentTime
    void v?.play()
    void a?.play()
    set_tocando(true)
  }

  return (
    <div className="relative aspect-video bg-black" data-testid="previa-cena">
      {previa.video_url ? (
        <video
          ref={el_video} src={previa.video_url} poster={previa.imagem_url ?? undefined} muted={tem_audio} preload="none"
          className="size-full object-contain" data-testid="previa-video"
          onTimeUpdate={() => ao_tempo('video')} onEnded={() => set_tocando(false)}
        />
      ) : (
        previa.imagem_url && <img src={previa.imagem_url} alt="Imagem da cena" className="size-full object-contain" data-testid="previa-imagem" />
      )}
      {previa.audio_url && (
        <audio
          ref={el_audio} src={previa.audio_url} preload="none" className="hidden" data-testid="previa-audio"
          onTimeUpdate={() => ao_tempo('audio')} onEnded={() => set_tocando(false)}
        />
      )}
      {legenda && (
        <div
          className="absolute inset-x-[8%] bottom-[8%] rounded bg-black/60 px-2 py-1 text-center whitespace-pre-line text-white"
          data-testid="legenda-cena"
        >
          {legenda}
        </div>
      )}
      <Button
        type="button" size="icon-sm" variant="secondary" className="absolute top-2 right-2"
        aria-label={tocando ? 'Pausar' : 'Tocar'} data-testid="play-cena" onClick={alternar}
      >
        {tocando ? <Pause /> : <Play />}
      </Button>
    </div>
  )
}
