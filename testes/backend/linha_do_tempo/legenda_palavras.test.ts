// narracao-primeiro · 4.1 · Legenda por palavra: blocos de até N palavras e 2 linhas de 42 caracteres.
import { describe, expect, it } from 'vitest'
import { montar_legenda_palavras, type CenaComPalavras } from '../../../backend/linha_do_tempo/legenda_palavras'

function fala(texto: string, passo = 0.3): { texto: string; inicio: number; fim: number }[] {
  return texto.split(' ').map((t, i) => ({ texto: t, inicio: i * passo, fim: i * passo + passo - 0.05 }))
}

describe('montar_legenda_palavras', () => {
  it('5 palavras viram 4 + 1, com tempos absolutos', () => {
    const cena: CenaComPalavras = { cena_id: 'c2', inicio_s: 2.4, palavras: fala('A guerra começou em agosto.') }
    const itens = montar_legenda_palavras([cena], 4)
    expect(itens).toHaveLength(2)
    expect(itens[0].palavras.map((p) => p.texto)).toEqual(['A', 'guerra', 'começou', 'em'])
    expect(itens[1].palavras.map((p) => p.texto)).toEqual(['agosto.'])
    expect(itens[0].palavras[0].inicio_s).toBeCloseTo(2.4, 5)
    expect(itens[0].inicio_s).toBeCloseTo(2.4, 5)
    expect(itens[0].fim_s).toBeCloseTo(itens[0].palavras[3].fim_s, 5)
    expect(itens[0].cena_id).toBe('c2')
    expect(new Set(itens.map((i) => i.id)).size).toBe(2)
  })

  it('não atravessa frase', () => {
    const cena: CenaComPalavras = { cena_id: 'c1', inicio_s: 0, palavras: fala('Sim. Foi assim que tudo acabou?') }
    const itens = montar_legenda_palavras([cena], 4)
    expect(itens.map((i) => i.palavras.map((p) => p.texto))).toEqual([['Sim.'], ['Foi', 'assim', 'que', 'tudo'], ['acabou?']])
  })

  it('não atravessa cena', () => {
    const a: CenaComPalavras = { cena_id: 'a', inicio_s: 0, palavras: fala('um dois') }
    const b: CenaComPalavras = { cena_id: 'b', inicio_s: 5, palavras: fala('três quatro') }
    const itens = montar_legenda_palavras([a, b], 4)
    expect(itens.map((i) => i.cena_id)).toEqual(['a', 'b'])
    expect(itens[1].palavras[0].inicio_s).toBeCloseTo(5, 5)
  })

  it('respeita 2 linhas de 42 caracteres', () => {
    const longas = 'paralelepípedo'.repeat(1) // 14
    const texto = [longas, longas, longas, longas, longas, longas].join(' ') // 6 × 14 + 5 = 89 > 84
    const itens = montar_legenda_palavras([{ cena_id: 'x', inicio_s: 0, palavras: fala(texto) }], 12)
    expect(itens.length).toBeGreaterThan(1)
    for (const i of itens) {
      const linhas = linhas_de(i.palavras.map((p) => p.texto))
      expect(linhas.length).toBeLessThanOrEqual(2)
      for (const l of linhas) expect(l.length).toBeLessThanOrEqual(42)
    }
  })

  it('max_palavras pequeno e cena sem palavras', () => {
    const itens = montar_legenda_palavras(
      [{ cena_id: 'a', inicio_s: 0, palavras: fala('um dois três') }, { cena_id: 'b', inicio_s: 3, palavras: [] }],
      2,
    )
    expect(itens.map((i) => i.palavras.length)).toEqual([2, 1])
  })
})

// Mesma regra do módulo: tenta a linha única, senão a melhor divisão em duas.
function linhas_de(p: string[]): string[] {
  const inteira = p.join(' ')
  if (inteira.length <= 42) return [inteira]
  for (let i = 1; i < p.length; i++) {
    const a = p.slice(0, i).join(' ')
    const b = p.slice(i).join(' ')
    if (a.length <= 42 && b.length <= 42) return [a, b]
  }
  return [inteira]
}
