// Os modos do seletor de vídeo (kits-e-motores): Ken Burns ou o Wan 2.2 14B (o único motor).
// O projeto grava dois campos (`modo_video`, `modelo_movimento`); o seletor usa um valor só.
export type ModoVideo = 'ken_burns' | 'movimento'
export type ModeloMovimento = 'wan'
export type ValorModo = 'ken_burns' | ModeloMovimento

export const ITENS_MODO: Array<{ valor: ValorModo; titulo: string }> = [
  { valor: 'ken_burns', titulo: 'Ken Burns' },
  { valor: 'wan', titulo: 'Wan 2.2 14B' },
]

// Valor do seletor -> campos do projeto. `ken_burns` não toca no `modelo_movimento` (preserva a escolha).
export function campos_do_modo(valor: string): { modo_video: ModoVideo; modelo_movimento?: ModeloMovimento } | null {
  if (valor === 'wan') return { modo_video: 'movimento', modelo_movimento: 'wan' }
  if (valor === 'ken_burns') return { modo_video: 'ken_burns' }
  return null
}

// Campos do projeto -> valor do seletor.
export function valor_do_modo(modo_video: string | undefined, _modelo_movimento?: string): ValorModo {
  if (modo_video === 'movimento') return 'wan'
  return 'ken_burns'
}
