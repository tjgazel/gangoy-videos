// narracao-primeiro · 5.1 · Cálculos puros da composição (sem React, sem `remotion`): o quadro decide a cena,
// a palavra falada e a transformação do Ken Burns. Tempos da linha do tempo em segundos; aqui viram quadros.
import type {
  ItemCena,
  ItemLegenda,
  LinhaDoTempo,
  MovimentoKenBurnsLinha,
  PalavraLegenda,
} from '../compartilhado/contratos/linha_do_tempo'

// Mesmo zoom máximo do Ken Burns do ffmpeg (backend/midia/ken_burns.ts).
export const ZOOM_MAXIMO_KEN_BURNS = 0.15

// Escala em torno do centro e deslocamento em fração da largura/altura do quadro (positivo = para a direita/baixo).
export interface TransformacaoKenBurns {
  escala: number
  x: number
  y: number
}

export function duracao_em_quadros(linha: Pick<LinhaDoTempo, 'fps' | 'duracao_s'>): number {
  return Math.max(1, Math.round(linha.duracao_s * linha.fps))
}

// Início inclusivo, fim exclusivo; o último quadro do episódio fica com a última cena.
export function cena_no_quadro(cenas: readonly ItemCena[], quadro: number, fps: number): ItemCena | null {
  if (cenas.length === 0) return null
  const t = quadro / fps
  const achada = cenas.find((c) => t >= c.inicio_s && t < c.fim_s)
  if (achada) return achada
  const ultima = cenas[cenas.length - 1]
  return t >= ultima.fim_s ? ultima : null
}

// Índice da palavra falada no quadro, ou -1 se nenhuma.
export function palavra_ativa_no_quadro(palavras: readonly PalavraLegenda[], quadro: number, fps: number): number {
  const t = quadro / fps
  return palavras.findIndex((p) => t >= p.inicio_s && t < p.fim_s)
}

// Bloco de legenda visível no quadro; fora dos blocos, nada.
export function legenda_no_quadro(blocos: readonly ItemLegenda[], quadro: number, fps: number): ItemLegenda | null {
  const t = quadro / fps
  return blocos.find((b) => t >= b.inicio_s && t < b.fim_s) ?? null
}

// Progresso 0..1 do quadro dentro da cena (preso nos extremos).
export function progresso_da_cena(cena: Pick<ItemCena, 'inicio_s' | 'fim_s'>, quadro: number, fps: number): number {
  const duracao = cena.fim_s - cena.inicio_s
  if (duracao <= 0) return 0
  return Math.min(1, Math.max(0, (quadro / fps - cena.inicio_s) / duracao))
}

// Mesmos movimentos do zoompan: zoom_in/zoom_out no centro; pans com zoom fixo de 1,15 percorrendo a imagem.
// No pan, a janela do ffmpeg anda de uma ponta à outra; com a escala em torno do centro, isso é um deslocamento
// de ±(zoom-1)/2 da largura.
export function transformacao_ken_burns(movimento: MovimentoKenBurnsLinha, progresso: number): TransformacaoKenBurns {
  const p = Math.min(1, Math.max(0, progresso))
  const z = ZOOM_MAXIMO_KEN_BURNS
  const meia_folga = z / 2
  switch (movimento) {
    case 'zoom_in':
      return { escala: 1 + z * p, x: 0, y: 0 }
    case 'zoom_out':
      return { escala: 1 + z - z * p, x: 0, y: 0 }
    case 'pan_esquerda':
      return { escala: 1 + z, x: -meia_folga + z * p, y: 0 }
    case 'pan_direita':
      return { escala: 1 + z, x: meia_folga - z * p, y: 0 }
  }
}
