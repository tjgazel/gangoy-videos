// Os três modos do seletor de vídeo (movimento-real-comfyui · D1): Ken Burns ou um dos dois modelos
// de movimento. O projeto grava dois campos (`modo_video`, `modelo_movimento`); o seletor usa um valor só.
export type ModoVideo = 'ken_burns' | 'movimento'
export type ModeloMovimento = 'ltx' | 'wan'
export type ValorModo = 'ken_burns' | ModeloMovimento

export const ITENS_MODO: Array<{ valor: ValorModo; titulo: string }> = [
  { valor: 'ken_burns', titulo: 'Ken Burns' },
  { valor: 'ltx', titulo: 'LTX-Video (leve)' },
  { valor: 'wan', titulo: 'Wan 2.2 5B (qualidade)' },
]

// Valor do seletor -> campos do projeto. `ken_burns` não toca no `modelo_movimento` (preserva a escolha).
export function campos_do_modo(valor: string): { modo_video: ModoVideo; modelo_movimento?: ModeloMovimento } | null {
  if (valor === 'ltx' || valor === 'wan') return { modo_video: 'movimento', modelo_movimento: valor }
  if (valor === 'ken_burns') return { modo_video: 'ken_burns' }
  return null
}

// Campos do projeto -> valor do seletor.
export function valor_do_modo(modo_video: string | undefined, modelo_movimento: string | undefined): ValorModo {
  if (modo_video === 'movimento') return modelo_movimento === 'wan' ? 'wan' : 'ltx'
  return 'ken_burns'
}
