// Estado e controles do player do episódio: prévia das cenas, cena atual, play/pausa, timer da cena sem mídia
// e legenda no tempo. O player só desenha o que este hook devolve.
import { useCallback, useEffect, useRef, useState } from 'react'
import { obter_previa_episodio, type PreviaCena } from '@/api'
import { legenda_no_tempo } from '@/componentes/episodio/legenda'

export function use_player_episodio(projeto_id: string, n: number) {
  const [cenas, setCenas] = useState<PreviaCena[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [indice, setIndice] = useState(0)
  const [tocando, setTocando] = useState(true)
  const [tempo, setTempo] = useState(0)
  const el_video = useRef<HTMLVideoElement>(null)
  const el_audio = useRef<HTMLAudioElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const total = cenas.length
  const cena: PreviaCena | null = cenas[indice] ?? null
  const sem_midia = !!cena && !cena.video_url && !cena.imagem_url
  const legenda_atual = cena ? legenda_no_tempo(cena.legendas, tempo) : ''

  const limpar_timer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }, [])

  const seguinte = useCallback(() => {
    if (indice + 1 < total) setIndice(indice + 1)
    else {
      setTocando(false)
      limpar_timer()
    }
  }, [indice, total, limpar_timer])

  const ir_para = (i: number) => {
    if (i >= 0 && i < total) setIndice(i)
  }

  // Carrega a prévia do episódio.
  useEffect(() => {
    let ativo = true
    setCarregando(true)
    setErro(null)
    obter_previa_episodio(projeto_id, n)
      .then((r) => {
        if (ativo) setCenas(r.cenas)
      })
      .catch((e: unknown) => {
        if (ativo) setErro(e instanceof Error && e.message ? e.message : 'Falha ao carregar a prévia do episódio.')
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
    }
  }, [projeto_id, n])

  // Dá play no vídeo e no áudio; se o navegador recusar (autoplay bloqueado), o botão volta a "Tocar".
  const tocar_midias = () => {
    for (const el of [el_video.current, el_audio.current]) {
      const promessa = el?.play?.()
      if (promessa && typeof promessa.catch === 'function') {
        promessa.catch(() => {
          setTocando(false)
          limpar_timer()
        })
      }
    }
  }

  // Sem áudio nem vídeo que avisem o fim da cena, vale o timer de `duracao_s`.
  const armar_timer = () => {
    limpar_timer()
    if (!cena || cena.audio_url || cena.video_url) return
    timer.current = setTimeout(seguinte, Math.max(0, cena.duracao_s) * 1000)
  }

  // Ao trocar de cena (ou quando a lista chega): zera o tempo, dá play e arma o timer. O vídeo e o áudio
  // da cena já existem no DOM aqui (o efeito roda depois da renderização). Ao desmontar, limpa o timer.
  useEffect(() => {
    if (carregando || !cena) return
    setTempo(0)
    if (tocando) {
      tocar_midias()
      armar_timer()
    }
    return limpar_timer
    // `tocando` muda só pela alternância abaixo; aqui só reage à cena e ao carregamento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carregando, indice, cenas])

  const alternar = () => {
    const vai_tocar = !tocando
    setTocando(vai_tocar)
    if (vai_tocar) {
      tocar_midias()
      armar_timer()
    } else {
      el_video.current?.pause?.()
      el_audio.current?.pause?.()
      limpar_timer()
    }
  }

  const ao_tempo = () => {
    const el = cena?.audio_url ? el_audio.current : el_video.current
    if (el) setTempo(el.currentTime)
  }

  // O vídeo só decide o fim da cena quando não há áudio.
  const video_terminou = () => {
    if (!cena?.audio_url) seguinte()
  }

  return {
    cenas, carregando, erro, indice, tocando, cena, total, sem_midia, legenda_atual,
    el_video, el_audio, ir_para, alternar, ao_tempo, video_terminou, seguinte,
  }
}
