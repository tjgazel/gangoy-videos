// pacote-publicacao · 5.1 (D8) · `aparar_tags`: função pura que deixa as tags dentro dos limites do YouTube.
import { MAX_SOMA_TAGS, soma_tags } from '../../compartilhado/contratos/pacote'

export const MAX_TAG = 30

/** Sem `#`, sem repetidas (ignorando maiúsculas), cada uma até 30 caracteres; descarta as últimas até somar 500 com as vírgulas. */
export function aparar_tags(tags: readonly string[]): string[] {
  const vistas = new Set<string>()
  const limpas: string[] = []
  for (const bruta of tags) {
    const tag = bruta.trim().replace(/^#+/, '').trim().slice(0, MAX_TAG).trim()
    if (!tag || vistas.has(tag.toLowerCase())) continue
    vistas.add(tag.toLowerCase())
    limpas.push(tag)
  }
  while (limpas.length > 0 && soma_tags(limpas) > MAX_SOMA_TAGS) limpas.pop()
  return limpas
}
