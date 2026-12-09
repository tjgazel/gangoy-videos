// F0 · T-8 · Matriz de sugestões (C-4, função pura):
//  - matriz_recomenda_llvm_imagem_movimento: faixas de VRAM livre → classes
//    < 4 GB → llm não recomendado · imagem baixa · movimento 720p
//    4–<8 GB → médio · média · 1080p
//    >= 8 GB → grande · alta · 4k
//  - valores fora das faixas (0, negativos) caem na faixa mínima
import { describe, expect, it } from 'vitest'
import { sugerir } from '../../../backend/sistema/matriz_sugestoes'

describe('F0 T-8 — matriz de sugestões (C-4)', () => {
  it('matriz_recomenda_llvm_imagem_movimento: cada faixa de VRAM livre devolve as classes', () => {
    expect(sugerir(2)).toEqual({ llm: 'nao_recomendado', imagem: 'baixa', movimento: '720p' })
    expect(sugerir(4)).toEqual({ llm: 'medio', imagem: 'media', movimento: '1080p' })
    expect(sugerir(6)).toEqual({ llm: 'medio', imagem: 'media', movimento: '1080p' })
    expect(sugerir(7.9)).toEqual({ llm: 'medio', imagem: 'media', movimento: '1080p' })
    expect(sugerir(8)).toEqual({ llm: 'grande', imagem: 'alta', movimento: '4k' })
    expect(sugerir(24)).toEqual({ llm: 'grande', imagem: 'alta', movimento: '4k' })
  })

  it('matriz_aceita_valor_fora_das_faixas: 0 e negativos → faixa mínima, sem quebra', () => {
    expect(sugerir(0)).toEqual({ llm: 'nao_recomendado', imagem: 'baixa', movimento: '720p' })
    expect(sugerir(-5)).toEqual({ llm: 'nao_recomendado', imagem: 'baixa', movimento: '720p' })
  })
})
