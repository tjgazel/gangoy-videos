// narracao-primeiro · 3.2 · Alinhamento das palavras ouvidas ao texto do roteiro (design D2).
// Função pura: grafia do roteiro, tempos da transcrição.
import { describe, expect, it } from 'vitest'
import { alinhar_palavras } from '../../../backend/voz/alinhar_palavras'
import type { PalavraFala } from '../../../backend/voz/transcritor'

// Palavras de 1 s cada, em sequência, a partir do texto.
function ouvir(texto: string, passo = 1): PalavraFala[] {
  return texto.split(' ').map((t, i) => ({ texto: t, inicio: i * passo, fim: (i + 1) * passo }))
}

describe('alinhar_palavras', () => {
  it('mantém a grafia do roteiro e troca "arquiduk" por "arquiduque" com o tempo da palavra trocada', () => {
    const r = alinhar_palavras('Em 1914, o arquiduque morreu.', ouvir('em 1914 o arquiduk morreu'))
    expect(r.map((p) => p.texto)).toEqual(['Em', '1914,', 'o', 'arquiduque', 'morreu.'])
    expect(r[3]).toEqual({ texto: 'arquiduque', inicio: 3, fim: 4 })
    expect(r[4]).toEqual({ texto: 'morreu.', inicio: 4, fim: 5 })
  })

  it('palavra não ouvida é interpolada entre as vizinhas', () => {
    const ouvidas: PalavraFala[] = [
      { texto: 'a', inicio: 0, fim: 1 },
      { texto: 'c', inicio: 1.5, fim: 2.5 },
    ]
    const r = alinhar_palavras('a b c', ouvidas)
    expect(r[1]).toEqual({ texto: 'b', inicio: 1, fim: 1.5 })
    expect(r[0].fim).toBe(1)
    expect(r[2].inicio).toBe(1.5)
  })

  it('palavra ouvida que não está no roteiro é descartada', () => {
    const r = alinhar_palavras('o dragão voou', ouvir('o ahn dragão voou'))
    expect(r.map((p) => p.texto)).toEqual(['o', 'dragão', 'voou'])
    expect(r[1]).toEqual({ texto: 'dragão', inicio: 2, fim: 3 })
  })

  it('número por extenso na transcrição casa com o algarismo do roteiro', () => {
    const ouvidas = ouvir('em mil novecentos e quatorze o rei morreu')
    const r = alinhar_palavras('Em 1914 o rei morreu', ouvidas)
    expect(r.map((p) => p.texto)).toEqual(['Em', '1914', 'o', 'rei', 'morreu'])
    expect(r[1]).toEqual({ texto: '1914', inicio: 1, fim: 5 })
    expect(r[2].inicio).toBe(5)
  })

  it('trecho com contagens diferentes divide o tempo pelo tamanho das palavras', () => {
    // roteiro "aaaa bbbbbb" (2 palavras) contra uma só ouvida "xyz" de 0 a 10 s, entre âncoras.
    const ouvidas: PalavraFala[] = [
      { texto: 'um', inicio: 0, fim: 1 },
      { texto: 'xyz', inicio: 1, fim: 11 },
      { texto: 'fim', inicio: 11, fim: 12 },
    ]
    const r = alinhar_palavras('um aaaa bbbbbb fim', ouvidas)
    expect(r[1].inicio).toBe(1)
    expect(r[1].fim).toBeCloseTo(5, 5)
    expect(r[2].inicio).toBeCloseTo(5, 5)
    expect(r[2].fim).toBe(11)
  })

  it('remove a rubrica do roteiro antes de alinhar', () => {
    const r = alinhar_palavras('— Vamos embora — disse ela, baixinho.', ouvir('vamos embora'))
    expect(r.map((p) => p.texto)).toEqual(['Vamos', 'embora.'])
  })

  it('tempos crescentes; sem palavras ouvidas devolve lista vazia', () => {
    const r = alinhar_palavras('um dois três quatro', ouvir('um quatro'))
    for (let i = 1; i < r.length; i++) {
      expect(r[i].inicio).toBeGreaterThanOrEqual(r[i - 1].inicio)
      expect(r[i].fim).toBeGreaterThanOrEqual(r[i].inicio)
    }
    expect(alinhar_palavras('um dois', [])).toEqual([])
  })
})
