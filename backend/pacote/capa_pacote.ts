// pacote-publicacao · 4.3 · D7 · Funções puras da capa: prompt do fundo, semente e assinatura.
import { createHash } from 'node:crypto'
import type { MarcaCanal } from '../../compartilhado/contratos/canal'
import { seed_de_hex } from '../midia/prompt_cena'

/** Pede espaço livre para o texto e nenhuma letra no fundo (o texto vem do Remotion). */
export const SUFIXO_SEM_TEXTO =
  'youtube thumbnail background, wide cinematic composition, empty space on the left for text overlay, no text, no letters, no watermark'
export const NEGATIVO_CAPA = 'text, letters, words, typography, watermark, logo, signature, blurry, lowres, deformed'

/** Prompt positivo do fundo: `capa_prompt` + estilo do visual da série + sufixo sem texto. */
export function prompt_fundo_capa(capa_prompt: string, estilo_visual: string | null): string {
  const base = capa_prompt.trim().replace(/[.\s]+$/, '')
  return [base, (estilo_visual ?? '').trim(), SUFIXO_SEM_TEXTO].filter(Boolean).join(', ')
}

/** Semente (48 bits) derivada do episódio e de `capa_variacao`: "Outra versão" soma 1 e troca o fundo. */
export function semente_capa(projeto_id: string, numero: number, variacao: number): number {
  return seed_de_hex(createHash('sha256').update(`capa:${projeto_id}:${numero}:${variacao}`).digest('hex'))
}

export interface EntradaAssinaturaCapa {
  prompt: string
  variacao: number
  texto: string
  marca: MarcaCanal
}

/** Hash das entradas da capa; diferente da gravada em `pacotes.capa_assinatura` = capa desatualizada. */
export function assinatura_capa(e: EntradaAssinaturaCapa): string {
  const { cor_principal, cor_destaque, fonte_titulos, logo } = e.marca
  return createHash('sha256')
    .update(JSON.stringify([e.prompt, e.variacao, e.texto, [cor_principal, cor_destaque, fonte_titulos, logo]]))
    .digest('hex')
}
