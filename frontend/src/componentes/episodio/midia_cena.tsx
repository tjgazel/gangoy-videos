// Mídia de uma cena no card de edição: vídeo (ou imagem), player da voz, selos de "desatualizado" e,
// com job da cena na fila, o progresso ou o erro. Só apresenta; quem gera é o card.
// Props: `projeto_id`/`ordem` identificam a cena; `estado_render`/`estado_voz` vêm do projeto atual;
// `voz_usada` e `audio_exigido` explicam a faixa de voz; com `previa` mostra o player combinado
// (e esconde voz à parte, selos e jobs, que passam ao selo único do card); `fala` é a legenda sem áudio.
import type { EstadoRender, EstadoVoz, PreviaCena } from '@/api'
import { url_midia } from '@/api'
import { PreviaCenaPlayer } from './cena/previa_cena'
import { EstadoMidiaCena } from './cena/estado_midia_cena'

export interface MidiaCenaProps {
  projeto_id: string
  ordem: number
  estado_render?: EstadoRender['cenas'][number] | null
  estado_voz?: EstadoVoz['cenas'][number] | null
  voz_usada?: string | null
  audio_exigido?: boolean
  previa?: PreviaCena | null
  fala?: string | null
}

export function MidiaCena(p: MidiaCenaProps) {
  const { projeto_id, ordem, estado_render, estado_voz } = p
  const url_imagem = estado_render?.imagem
    ? url_midia(projeto_id, `cena_${ordem}/imagem.png`, estado_render.imagem_atualizada_em)
    : null
  // O contrato traz a URL pronta do vídeo (já com `?v=<mtime>` e sem token): refaz com url_midia.
  const v = estado_render?.video_url
  const url_video =
    estado_render?.video && v ? url_midia(projeto_id, `cena_${ordem}/video.mp4`, /[?&]v=([^&]+)/.exec(v)?.[1] ?? null) : null
  const url_audio = estado_voz?.audio ? url_midia(projeto_id, `cena_${ordem}/audio.wav`, estado_voz.atualizado_em) : null

  return (
    <div data-testid="midia-cena">
      {p.previa ? (
        <PreviaCenaPlayer previa={p.previa} fala={p.fala} />
      ) : url_video ? (
        <video
          src={url_video} poster={url_imagem ?? undefined} controls preload="none"
          className="aspect-video w-full bg-black" data-testid="midia-video"
        />
      ) : url_imagem ? (
        <img src={url_imagem} alt="Imagem da cena" className="aspect-video w-full object-cover" data-testid="midia-imagem" />
      ) : (
        <div className="flex aspect-video items-center justify-center rounded bg-muted text-muted-foreground" data-testid="midia-vazio">
          Sem imagem
        </div>
      )}
      {!p.previa && (
        <EstadoMidiaCena
          projeto_id={projeto_id} ordem={ordem} estado_render={estado_render} estado_voz={estado_voz}
          url_audio={url_audio} voz_usada={p.voz_usada} audio_exigido={p.audio_exigido}
        />
      )}
    </div>
  )
}
