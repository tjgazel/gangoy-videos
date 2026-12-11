// referencias-visuais · 3.1 (D3) · Prompt, tamanho, seed e assinatura da candidata de referência de uma ficha.
// Função pura: só inglês (a `descricao_visual_en` da ficha), um texto fixo do tipo e o estilo do visual da série.
import { createHash } from 'node:crypto'

export type TipoReferencia = 'personagem' | 'objeto' | 'cenario'

export interface FichaReferencia {
  tipo: TipoReferencia
  descricao_visual_en: string | null
  // Seed da ficha (hex de 64 caracteres, `computar_seed`).
  seed: string
}

export interface PromptReferencia {
  positivo: string
  negativo: string
  largura: number
  altura: number
}

// Múltiplos de 16 (o latente do klein pede isso).
export const TAMANHO_REFERENCIA: Record<TipoReferencia, { largura: number; altura: number }> = {
  personagem: { largura: 832, altura: 1216 },
  objeto: { largura: 1024, altura: 1024 },
  cenario: { largura: 1280, altura: 720 },
}

const TEXTO_TIPO: Record<TipoReferencia, string> = {
  personagem: 'Full body character reference, a single person standing alone, front view, plain neutral background, even lighting',
  objeto: 'Single object reference, isolated and centered, plain neutral background, even lighting',
  cenario: 'Empty location reference, wide establishing view, no people, no characters',
}

// Mesmo texto negativo das cenas (o grafo com cfg 1 o zera, mas ele fica no pedido).
export const NEGATIVO_REFERENCIA =
  'blurry, lowres, deformed, bad anatomy, extra limbs, text, watermark, logo, jpeg artifacts, floating objects'

const PASSO_SEED = 7919
const LIMITE_SEED = 2 ** 48
const CANDIDATAS_POR_RODADA = 4

export function prompt_referencia(ficha: FichaReferencia, estilo_visual: string | null): PromptReferencia {
  const descricao = (ficha.descricao_visual_en ?? '').trim().replace(/[.\s]+$/, '')
  if (!descricao) throw new Error('A ficha não tem a descrição visual em inglês.')
  const estilo = (estilo_visual ?? '').trim()
  const positivo = [`${TEXTO_TIPO[ficha.tipo]}.`, `${descricao}.`, estilo].filter(Boolean).join(' ')
  return { positivo, negativo: NEGATIVO_REFERENCIA, ...TAMANHO_REFERENCIA[ficha.tipo] }
}

// D3 · (seed da ficha + ((rodada − 1) × 4 + índice) × 7919) mod 2^48; rodada ≥ 1, índice de 1 a 4.
export function seed_candidata(seed_hex: string, rodada: number, indice: number): number {
  const base = Number.parseInt(seed_hex.slice(0, 12), 16)
  return (base + ((rodada - 1) * CANDIDATAS_POR_RODADA + indice) * PASSO_SEED) % LIMITE_SEED
}

// D3 · hash(positivo, largura, altura): o seed fica de fora, então outra rodada não desatualiza a aprovada.
export function assinatura_candidata(prompt: PromptReferencia): string {
  return createHash('sha256').update(JSON.stringify([prompt.positivo, prompt.largura, prompt.altura])).digest('hex')
}
