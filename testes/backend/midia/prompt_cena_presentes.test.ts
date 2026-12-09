// Presentes gravados e variação de enquadramento/seed no prompt de cena.
import { describe, expect, it } from 'vitest'
import { montar_prompt_cena, seed_de_hex, type PersonagemPrompt } from '../../../backend/midia/prompt_cena'

const bia: PersonagemPrompt = {
  nome: 'Bia',
  descricao_visual: 'menina de tranças e vestido amarelo',
  descricao_visual_en: 'girl with braids, yellow dress',
  seed: 'a'.repeat(16) + '1',
  criado_em: 1,
}
const ze: PersonagemPrompt = {
  nome: 'Zé',
  descricao_visual: 'menino de boné azul',
  descricao_visual_en: 'boy in a blue cap',
  seed: 'b'.repeat(16) + '2',
  criado_em: 2,
}

function cena(descricao: string, extra: Record<string, unknown> = {}) {
  return { projeto_id: 'p1', ordem: 1, descricao, seed: 'c'.repeat(20), ...extra }
}

describe('prompt_cena · presentes gravados e variação', () => {
  it('Personagem sem o nome no texto: presentes ["Bia"] traz a ficha da Bia', () => {
    const r = montar_prompt_cena({ cena: cena('a menina corre pelo campo', { presentes: ['Bia'] }), personagens: [bia, ze], resolucao: '720p' })
    expect(r.positivo).toContain('girl with braids, yellow dress')
    expect(r.presentes).toEqual(['Bia'])
    expect(r.seed).toBe(seed_de_hex(bia.seed))
  })

  it('presentes gravados ignoram nome no texto', () => {
    const r = montar_prompt_cena({ cena: cena('Zé olha a Bia', { presentes: ['Bia'] }), personagens: [bia, ze], resolucao: '720p' })
    expect(r.positivo).not.toContain('boy in a blue cap')
    expect(r.presentes).toEqual(['Bia'])
  })

  it('presentes [] significa ninguém, mesmo com nome no texto', () => {
    const r = montar_prompt_cena({ cena: cena('Bia corre', { presentes: [] }), personagens: [bia], resolucao: '720p' })
    expect(r.presentes).toEqual([])
  })

  it('presentes null mantém a busca no texto', () => {
    const r = montar_prompt_cena({ cena: cena('Bia corre', { presentes: null }), personagens: [bia, ze], resolucao: '720p' })
    expect(r.presentes).toEqual(['Bia'])
  })

  it('Partes com imagens diferentes: variacao 0 e 1 mudam seed e enquadramento', () => {
    const base = { personagens: [bia], resolucao: '720p' as const }
    const sem = montar_prompt_cena({ ...base, cena: cena('a menina corre', { presentes: ['Bia'] }) })
    const v0 = montar_prompt_cena({ ...base, cena: cena('a menina corre', { presentes: ['Bia'], variacao: 0 }) })
    const v1 = montar_prompt_cena({ ...base, cena: cena('a menina corre', { presentes: ['Bia'], variacao: 1 }) })
    expect(v1.seed).not.toBe(v0.seed)
    expect(v1.seed).toBe((seed_de_hex(bia.seed) + 7919) % 2 ** 48)
    expect(v1.positivo).toContain('close-up shot')
    expect(v0.positivo).not.toContain('close-up shot')
    expect(v0.positivo).toBe(sem.positivo)
  })

  it('variacao 0 é igual ao de hoje (seed e positivo)', () => {
    const base = { personagens: [bia, ze], resolucao: '720p' as const }
    const a = montar_prompt_cena({ ...base, cena: cena('Bia e Zé conversam', { falante: 'Zé' }) })
    const b = montar_prompt_cena({ ...base, cena: cena('Bia e Zé conversam', { falante: 'Zé', variacao: 0 }) })
    expect(b).toEqual(a)
  })

  it('variacao 5 volta ao enquadramento vazio, mas com seed diferente', () => {
    const base = { personagens: [bia], resolucao: '720p' as const }
    const a = montar_prompt_cena({ ...base, cena: cena('Bia corre') })
    const b = montar_prompt_cena({ ...base, cena: cena('Bia corre', { variacao: 5 }) })
    expect(b.positivo).toBe(a.positivo)
    expect(b.seed).not.toBe(a.seed)
  })
})
