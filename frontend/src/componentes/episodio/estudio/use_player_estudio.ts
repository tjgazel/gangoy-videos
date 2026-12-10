// Controle do player do Estúdio: quadro atual (agulha), play/pausa, cena sob a agulha e navegação por cena.
// Escuta os eventos do PlayerRef do Remotion; `ir_para` leva o player a um instante da linha do tempo.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PlayerRef } from '@remotion/player'
import type { ItemCena, LinhaDoTempo } from '@compartilhado/contratos/linha_do_tempo'

export type ControlePlayer = ReturnType<typeof use_player_estudio>

export function use_player_estudio(linha: LinhaDoTempo | null) {
  const player_ref = useRef<PlayerRef>(null)
  const [quadro, setQuadro] = useState(0)
  const [tocando, setTocando] = useState(false)
  const fps = linha?.fps ?? 30
  const cenas: ItemCena[] = linha?.trilhas.flatMap((t) => (t.tipo === 'cenas' ? t.itens : [])) ?? []
  const tempo_s = quadro / fps

  let indice = cenas.findIndex((c) => tempo_s >= c.inicio_s && tempo_s < c.fim_s)
  if (indice < 0) indice = cenas.length && tempo_s >= cenas[cenas.length - 1].fim_s ? cenas.length - 1 : 0
  const cena_atual = cenas[indice] ?? null

  const tem_linha = linha !== null
  useEffect(() => {
    const p = player_ref.current
    if (!p) return
    const ao_quadro = (e: { detail: { frame: number } }) => setQuadro(e.detail.frame)
    const ao_tocar = () => setTocando(true)
    const ao_parar = () => setTocando(false)
    p.addEventListener('frameupdate', ao_quadro)
    p.addEventListener('play', ao_tocar)
    p.addEventListener('pause', ao_parar)
    p.addEventListener('ended', ao_parar)
    return () => {
      p.removeEventListener('frameupdate', ao_quadro)
      p.removeEventListener('play', ao_tocar)
      p.removeEventListener('pause', ao_parar)
      p.removeEventListener('ended', ao_parar)
    }
  }, [tem_linha])

  const ir_para = useCallback(
    (segundos: number) => {
      const frame = Math.max(0, Math.round(segundos * fps))
      player_ref.current?.seekTo(frame)
      setQuadro(frame)
    },
    [fps],
  )
  const alternar = () => player_ref.current?.toggle()
  const tocar_do_inicio = () => {
    ir_para(0)
    player_ref.current?.play()
  }
  const anterior = () => cenas[indice - 1] && ir_para(cenas[indice - 1].inicio_s)
  const seguinte = () => cenas[indice + 1] && ir_para(cenas[indice + 1].inicio_s)

  return { player_ref, quadro, tempo_s, tocando, cenas, indice, cena_atual, ir_para, alternar, tocar_do_inicio, anterior, seguinte }
}
