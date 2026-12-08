// F0 · T-1 · Validação do tema da interface (claro/escuro).
export const TEMAS_VALIDOS = ['claro', 'escuro'] as const
export type Tema = (typeof TEMAS_VALIDOS)[number]
export const TEMA_PADRAO: Tema = 'escuro'

// Retorna o tema quando for válido, ou null (a API devolve erro com mensagem).
export function validar_tema(valor: unknown): Tema | null {
  return typeof valor === 'string' && (TEMAS_VALIDOS as readonly string[]).includes(valor)
    ? (valor as Tema)
    : null
}
