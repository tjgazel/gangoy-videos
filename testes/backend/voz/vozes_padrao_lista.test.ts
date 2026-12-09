// vozes-padrao · 1.1 · Lista das 14 vozes padrão (spec voz-local-voxcpm "Vozes padrão").
import { describe, expect, it } from 'vitest'
import { VOZES_PADRAO, e_voz_padrao, id_voz_padrao } from '../../../compartilhado/contratos/vozes_padrao'

describe('lista de vozes padrão', () => {
  it('tem 4 de criança, 4 de adulto, 4 de idoso e 2 narradores, metade de cada gênero', () => {
    expect(VOZES_PADRAO).toHaveLength(14)
    for (const faixa of ['crianca', 'adulto', 'idoso'] as const) {
      const comuns = VOZES_PADRAO.filter((v) => v.faixa_etaria === faixa && !v.chave.startsWith('narrador'))
      expect(comuns).toHaveLength(4)
      expect(comuns.filter((v) => v.genero === 'masculino')).toHaveLength(2)
    }
    const narradores = VOZES_PADRAO.filter((v) => v.chave.startsWith('narrador'))
    expect(narradores.map((v) => [v.genero, v.faixa_etaria])).toEqual([['masculino', 'adulto'], ['feminino', 'adulto']])
  })

  it('tem chaves, ids e nomes únicos, com descrição e semente inteira', () => {
    const ids = VOZES_PADRAO.map((v) => id_voz_padrao(v.chave))
    expect(new Set(ids).size).toBe(14)
    expect(new Set(VOZES_PADRAO.map((v) => v.nome)).size).toBe(14)
    expect(ids[0]).toBe('padrao-crianca_m1')
    for (const v of VOZES_PADRAO) {
      expect(v.descricao.length).toBeGreaterThan(20)
      expect(Number.isInteger(v.semente)).toBe(true)
    }
  })

  it('reconhece o id padrão com e sem o prefixo do provedor', () => {
    expect(e_voz_padrao('voxcpm/padrao-idoso_f1')).toBe(true)
    expect(e_voz_padrao('padrao-idoso_f1')).toBe(true)
    expect(e_voz_padrao('voxcpm/3f2a')).toBe(false)
  })
})
