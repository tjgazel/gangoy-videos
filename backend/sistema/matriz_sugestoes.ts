// F0 · T-8 · Matriz de sugestões (C-4): função pura que casa a VRAM livre com a
// classe recomendada por eixo. Faixas (GB de VRAM livre):
//   < 4 GB   → llm não recomendado · imagem baixa · movimento 720p
//   4–<8 GB  → médio               · imagem média · 1080p
//   >= 8 GB  → grande              · alta         · 4k
export type ClasseLlm = 'nao_recomendado' | 'medio' | 'grande'
export type ClasseImagem = 'baixa' | 'media' | 'alta'
export type ClasseMovimento = '720p' | '1080p' | '4k'

export interface SugestaoRecursos {
  llm: ClasseLlm
  imagem: ClasseImagem
  movimento: ClasseMovimento
}

const MINIMA: SugestaoRecursos = { llm: 'nao_recomendado', imagem: 'baixa', movimento: '720p' }
const MEDIA: SugestaoRecursos = { llm: 'medio', imagem: 'media', movimento: '1080p' }
const MAXIMA: SugestaoRecursos = { llm: 'grande', imagem: 'alta', movimento: '4k' }

// C-4: dada uma VRAM livre, retorna a classe recomendada de LLM/imagem/movimento.
export function sugerir(vram_livre_gb: number): SugestaoRecursos {
  if (vram_livre_gb >= 8) return MAXIMA
  if (vram_livre_gb >= 4) return MEDIA
  return MINIMA
}
