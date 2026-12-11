// referencias-visuais · 3.1 · Prompt, tamanho, seed e assinatura da candidata de referência (função pura).
import { describe, expect, it } from 'vitest'
import { VISUAIS } from '../../../backend/modelos/visuais'
import {
  assinatura_candidata,
  prompt_referencia,
  seed_candidata,
  TAMANHO_REFERENCIA,
} from '../../../backend/personagens/prompt_referencia'

const estilo_2d = VISUAIS.find((v) => v.id === 'desenho_2d')!.estilo_prompt
const estilo_real = VISUAIS.find((v) => v.id === 'realista')!.estilo_prompt
const SEED = 'abcdef0123456789'.repeat(4)

const leo = { tipo: 'personagem' as const, descricao_visual_en: 'a ten-year-old boy with curly red hair and a green raincoat', seed: SEED }
const ovo = { tipo: 'objeto' as const, descricao_visual_en: 'a golden egg with small blue stripes', seed: SEED }
const cabana = { tipo: 'cenario' as const, descricao_visual_en: 'a wooden cabin by a frozen lake', seed: SEED }

describe('prompt_referencia', () => {
  it('cada tipo traz a ficha em inglês, o estilo do visual e o tamanho do tipo', () => {
    const p = prompt_referencia(leo, estilo_2d)
    const o = prompt_referencia(ovo, estilo_2d)
    const c = prompt_referencia(cabana, estilo_2d)
    expect(p.positivo).toContain(leo.descricao_visual_en)
    expect(o.positivo).toContain(ovo.descricao_visual_en)
    expect(c.positivo).toContain(cabana.descricao_visual_en)
    for (const x of [p, o, c]) expect(x.positivo).toContain(estilo_2d)
    expect([p, o, c].map((x) => [x.largura, x.altura])).toEqual([[832, 1216], [1024, 1024], [1280, 720]])
    expect(TAMANHO_REFERENCIA.personagem).toEqual({ largura: 832, altura: 1216 })
    expect(p.positivo).toMatch(/full body/i)
    expect(p.positivo).toMatch(/neutral background/i)
    expect(o.positivo).toMatch(/isolated/i)
    expect(c.positivo).toMatch(/no people/i)
  })

  it('o texto fixo do tipo difere entre personagem, objeto e cenário', () => {
    const textos = [leo, ovo, cabana].map((f) => prompt_referencia(f, null).positivo)
    expect(new Set(textos).size).toBe(3)
  })

  it('sem estilo de visual o positivo não leva estilo; negativo padrão sempre', () => {
    const p = prompt_referencia(leo, null)
    expect(p.positivo).not.toContain(estilo_2d)
    expect(p.negativo.length).toBeGreaterThan(10)
  })

  it('nunca leva a ficha em português: só o lado inglês entra', () => {
    const ficha = { ...leo, descricao_visual: 'um menino de dez anos com cabelo cacheado', descricao_visual_en: 'a boy with curly hair' }
    expect(prompt_referencia(ficha, estilo_2d).positivo).not.toContain('menino')
  })

  it('ficha sem inglês é erro (a rota recusa antes)', () => {
    expect(() => prompt_referencia({ ...leo, descricao_visual_en: '  ' }, estilo_2d)).toThrow(/inglês/)
    expect(() => prompt_referencia({ ...leo, descricao_visual_en: null }, estilo_2d)).toThrow(/inglês/)
  })
})

describe('seed_candidata', () => {
  it('rodada 1 se repete, são 4 valores diferentes e diferem dos da rodada 2', () => {
    const r1 = [1, 2, 3, 4].map((i) => seed_candidata(SEED, 1, i))
    const r1_de_novo = [1, 2, 3, 4].map((i) => seed_candidata(SEED, 1, i))
    const r2 = [1, 2, 3, 4].map((i) => seed_candidata(SEED, 2, i))
    expect(r1).toEqual(r1_de_novo)
    expect(new Set(r1).size).toBe(4)
    expect(r1.some((s) => r2.includes(s))).toBe(false)
    expect(new Set([...r1, ...r2]).size).toBe(8)
  })

  it('segue a fórmula do design e fica abaixo de 2^48', () => {
    const base = Number.parseInt(SEED.slice(0, 12), 16)
    expect(seed_candidata(SEED, 1, 1)).toBe((base + 1 * 7919) % 2 ** 48)
    expect(seed_candidata(SEED, 3, 2)).toBe((base + (2 * 4 + 2) * 7919) % 2 ** 48)
    expect(seed_candidata('ffffffffffff' + SEED, 5, 4)).toBeLessThan(2 ** 48)
  })

  it('fichas diferentes (seeds diferentes) dão seeds diferentes', () => {
    expect(seed_candidata('1'.repeat(64), 1, 1)).not.toBe(seed_candidata('2'.repeat(64), 1, 1))
  })
})

describe('assinatura_candidata', () => {
  it('é igual para o mesmo prompt e tamanho; muda com ficha, tipo ou estilo', () => {
    const a = assinatura_candidata(prompt_referencia(leo, estilo_2d))
    expect(a).toBe(assinatura_candidata(prompt_referencia({ ...leo }, estilo_2d)))
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(a).not.toBe(assinatura_candidata(prompt_referencia({ ...leo, descricao_visual_en: 'a girl' }, estilo_2d)))
    expect(a).not.toBe(assinatura_candidata(prompt_referencia(leo, estilo_real)))
    expect(a).not.toBe(assinatura_candidata(prompt_referencia({ ...leo, tipo: 'objeto' }, estilo_2d)))
  })

  it('não depende do seed (a rodada nova não desatualiza a aprovada)', () => {
    expect(assinatura_candidata(prompt_referencia(leo, estilo_2d))).toBe(
      assinatura_candidata(prompt_referencia({ ...leo, seed: 'f'.repeat(64) }, estilo_2d)),
    )
  })
})
