// video-ken-burns · design D-1 · Argumentos do ffmpeg para o movimento Ken Burns (zoom/pan sobre a
// imagem da cena). Módulo puro: não toca em disco nem em processos; só devolve `string[]`.
// As expressões do zoompan usam `on` (índice do frame de saída), não um acumulador, para o
// movimento ser função só do frame (determinístico e sem deriva de arredondamento).

export type MovimentoKenBurns = 'zoom_in' | 'zoom_out' | 'pan_esquerda' | 'pan_direita'

const MOVIMENTOS: readonly MovimentoKenBurns[] = ['zoom_in', 'zoom_out', 'pan_esquerda', 'pan_direita']

// Taxa de saída fixa do app e zoom máximo do movimento (15%).
const FPS_SAIDA = 24
const ZOOM_MAXIMO = 0.15

// Fator de ampliação da imagem antes do zoompan. 4x reduz o passo mínimo do recorte para 1/4 de
// pixel e tira o tremor do zoom lento.
export const FATOR_AMPLIACAO = 4

export interface OpcoesKenBurns {
  imagem: string
  saida: string
  duracao_s: number
  fps: number
  largura: number
  altura: number
  // Seed da cena (string hex, 005_cenas.sql): escolhe o movimento de forma reprodutível.
  seed: string
}

// Hash FNV-1a de 32 bits sobre os caracteres do seed.
function hash_fnv1a(texto: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

export function escolher_movimento(seed: string): MovimentoKenBurns {
  return MOVIMENTOS[hash_fnv1a(seed) % MOVIMENTOS.length]
}

export function total_frames(duracao_s: number, fps: number): number {
  return Math.max(1, Math.round(duracao_s * fps))
}

// Expressões z, x, y do zoompan (entre aspas simples no filtro) para cada movimento.
function expressoes(movimento: MovimentoKenBurns, n: number): { z: string; x: string; y: string } {
  const prog = `on/${Math.max(1, n - 1)}`
  const centro_x = 'iw/2-(iw/zoom/2)'
  const centro_y = 'ih/2-(ih/zoom/2)'
  switch (movimento) {
    case 'zoom_in':
      return { z: `1+${ZOOM_MAXIMO}*${prog}`, x: centro_x, y: centro_y }
    case 'zoom_out':
      return { z: `${1 + ZOOM_MAXIMO}-${ZOOM_MAXIMO}*${prog}`, x: centro_x, y: centro_y }
    case 'pan_esquerda':
      return { z: `${1 + ZOOM_MAXIMO}`, x: `(iw-iw/zoom)*(1-${prog})`, y: centro_y }
    case 'pan_direita':
      return { z: `${1 + ZOOM_MAXIMO}`, x: `(iw-iw/zoom)*${prog}`, y: centro_y }
  }
}

export function montar_args_ken_burns(opcoes: OpcoesKenBurns): string[] {
  const { imagem, saida, duracao_s, fps, largura, altura, seed } = opcoes
  const n = total_frames(duracao_s, fps)
  const { z, x, y } = expressoes(escolher_movimento(seed), n)
  const ampl_l = largura * FATOR_AMPLIACAO
  const ampl_a = altura * FATOR_AMPLIACAO
  const filtro =
    `scale=${ampl_l}:${ampl_a}:force_original_aspect_ratio=increase:flags=lanczos,` +
    `crop=${ampl_l}:${ampl_a},` +
    `zoompan=z='${z}':x='${x}':y='${y}':d=${n}:s=${largura}x${altura}:fps=${FPS_SAIDA}`
  return [
    '-y', '-hide_banner', '-nostats', '-progress', 'pipe:1',
    '-i', imagem,
    '-vf', filtro,
    '-frames:v', String(n), '-r', String(FPS_SAIDA),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    saida,
  ]
}
