// vozes-gratis · 3.1 · Comparação de pronúncia (spec checagem-pronuncia —
// "Áudio fiel" e "Palavra trocada"; design D5). Função pura: normaliza os dois
// textos, calcula o WER por Levenshtein em palavras e aponta o primeiro trecho
// divergente com as palavras originais.
import { describe, expect, it } from 'vitest'
import { comparar_pronuncia, LIMITE_PRONUNCIA } from '../../../backend/voz/comparar_pronuncia'

describe('comparar_pronuncia', () => {
  it('exporta o limite de 0,85', () => {
    expect(LIMITE_PRONUNCIA).toBe(0.85)
  })

  it('ignora pontuação, maiúsculas e acentos (Áudio fiel)', () => {
    const r = comparar_pronuncia('O dragão voou, sobre a aldeia!', 'o DRAGAO voou sobre a aldeia.')
    expect(r.semelhanca).toBe(1)
    expect(r.trecho).toBeNull()
  })

  it('"12" equivale a "doze" e "1960" a "mil novecentos e sessenta"', () => {
    expect(comparar_pronuncia('tenho 12 anos', 'tenho doze anos').semelhanca).toBe(1)
    expect(comparar_pronuncia('em 1960', 'em mil novecentos e sessenta').semelhanca).toBe(1)
    expect(comparar_pronuncia('200 fotos', 'duzentos fotos').semelhanca).toBe(1)
    expect(comparar_pronuncia('23 de janeiro', 'vinte e três de janeiro').semelhanca).toBe(1)
    expect(comparar_pronuncia('2026', 'dois mil e vinte e seis').semelhanca).toBe(1)
    expect(comparar_pronuncia('0 e 100 e 1100', 'zero e cem e mil e cem').semelhanca).toBe(1)
  })

  it('palavra trocada: semelhança abaixo de 1 e trecho "voou" → "vou" (Palavra trocada)', () => {
    const r = comparar_pronuncia('o dragão voou sobre a aldeia', 'o dragão vou sobre a aldeia')
    expect(r.semelhanca).toBeCloseTo(5 / 6, 5)
    expect(r.semelhanca).toBeLessThan(1)
    expect(r.trecho).toEqual({ esperado: 'voou', ouvido: 'vou' })
  })

  it('palavra que falta', () => {
    const r = comparar_pronuncia('o dragão voou sobre a aldeia', 'o dragão sobre a aldeia')
    expect(r.semelhanca).toBeCloseTo(5 / 6, 5)
    expect(r.trecho).toEqual({ esperado: 'voou', ouvido: '' })
  })

  it('palavra que sobra', () => {
    const r = comparar_pronuncia('o dragão voou sobre a aldeia', 'o dragão voou alto sobre a aldeia')
    expect(r.semelhanca).toBeCloseTo(5 / 6, 5)
    expect(r.trecho).toEqual({ esperado: '', ouvido: 'alto' })
  })

  it('o trecho usa as palavras originais e tem no máximo 6 de cada lado', () => {
    const r = comparar_pronuncia(
      'Um dois três quatro cinco seis sete oito nove dez',
      'um a b c d e f g h i',
    )
    expect(r.trecho).not.toBeNull()
    expect(r.trecho!.esperado.split(' ').length).toBeLessThanOrEqual(6)
    expect(r.trecho!.ouvido.split(' ').length).toBeLessThanOrEqual(6)
    expect(r.trecho!.esperado.startsWith('dois três')).toBe(true)
    expect(r.semelhanca).toBeGreaterThanOrEqual(0)
  })

  it('número divergente aparece com o algarismo original no trecho', () => {
    const r = comparar_pronuncia('o passo 3 é difícil', 'o passo quatro é difícil')
    expect(r.trecho).toEqual({ esperado: '3', ouvido: 'quatro' })
  })

  it('textos vazios, sem divisão por zero', () => {
    expect(comparar_pronuncia('', '')).toEqual({ semelhanca: 1, trecho: null })
    expect(comparar_pronuncia('  ...  ', '')).toEqual({ semelhanca: 1, trecho: null })
    expect(comparar_pronuncia('', 'olá mundo')).toEqual({
      semelhanca: 0,
      trecho: { esperado: '', ouvido: 'olá mundo' },
    })
    expect(comparar_pronuncia('olá mundo', '')).toEqual({
      semelhanca: 0,
      trecho: { esperado: 'olá mundo', ouvido: '' },
    })
  })

  it('semelhança fica limitada a [0, 1] quando sobra muita coisa', () => {
    const r = comparar_pronuncia('oi', 'um dois três quatro cinco')
    expect(r.semelhanca).toBe(0)
  })

  it('frases reais da prova: semelhança 1', () => {
    const f1 =
      'Em 23 de janeiro de 1960, dois homens fecharam a escotilha de uma esfera de aço e desceram ao ponto mais fundo dos oceanos.'
    expect(comparar_pronuncia(f1, f1)).toEqual({ semelhanca: 1, trecho: null })

    const r = comparar_pronuncia(
      'São quatro passos. O passo 3 é onde quase todo mundo erra. Em 2026, 200 fotos foram renomeadas em 10 segundos.',
      'São 4 passos. O passo três é onde quase todo mundo erra. Em 2026, 200 fotos foram renomeadas em dez segundos.',
    )
    expect(r).toEqual({ semelhanca: 1, trecho: null })
  })
})
