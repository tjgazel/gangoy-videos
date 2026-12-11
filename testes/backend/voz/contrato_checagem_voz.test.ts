// vozes-automaticas · 1.2 · Contrato da checagem de voz (D2, spec checagem-voz).
import { describe, expect, it } from 'vitest'
import { FRASE_NEUTRA, LIMITES_CHECAGEM_VOZ } from '../../../compartilhado/contratos'

describe('LIMITES_CHECAGEM_VOZ', () => {
  it('traz os limites de clareza, semelhança e tentativas', () => {
    expect(LIMITES_CHECAGEM_VOZ.clareza_min).toBe(0.9)
    expect(LIMITES_CHECAGEM_VOZ.semelhanca_max).toBe(0.7)
    expect(LIMITES_CHECAGEM_VOZ.tentativas).toBe(8)
    expect(LIMITES_CHECAGEM_VOZ.ajuste_apos).toBe(4)
  })

  it('traz as faixas de F0 por gênero e faixa etária', () => {
    const f = LIMITES_CHECAGEM_VOZ.faixas_f0
    expect(f.masculino.adulto).toEqual({ min: 75, max: 195 })
    expect(f.feminino.adulto).toEqual({ min: 150, max: 280 })
    expect(f.masculino.idoso).toEqual({ min: 75, max: 190 })
    expect(f.feminino.idoso).toEqual({ min: 140, max: 265 })
    expect(f.masculino.crianca).toEqual({ min: 220, max: 450 })
    expect(f.feminino.crianca).toEqual({ min: 220, max: 450 })
  })
})

describe('FRASE_NEUTRA', () => {
  it('tem uma frase não vazia por idioma', () => {
    expect(FRASE_NEUTRA.pt.length).toBeGreaterThan(20)
    expect(FRASE_NEUTRA.en.length).toBeGreaterThan(20)
  })

  // D3 · Com uma frase só (~5 s) a altura e a clareza oscilavam conforme o texto; duas frases (~10 s) estabilizam a medida.
  it('tem duas frases e fala por volta de 10 segundos (pelo menos 150 letras)', () => {
    for (const frase of [FRASE_NEUTRA.pt, FRASE_NEUTRA.en]) {
      expect(frase.length).toBeGreaterThanOrEqual(150)
      expect(frase.match(/[.!?](\s|$)/g)?.length).toBe(2)
    }
  })
})
