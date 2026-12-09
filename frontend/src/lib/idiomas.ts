// Nomes dos idiomas dos canais e das referências.
const NOMES_IDIOMA: Record<string, string> = { pt: 'Português', en: 'English' }

/** Nome do idioma pelo código; sem código, `vazio`. */
export function nome_idioma(codigo: string | null, vazio = 'Idioma ?'): string {
  return codigo ? (NOMES_IDIOMA[codigo] ?? codigo) : vazio
}
