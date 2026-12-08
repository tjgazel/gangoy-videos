// vozes-por-idade · T-1.4 · Rodízio por gênero e faixa etária (escolher_voz, função pura).
import { describe, expect, it } from 'vitest'
import { escolher_voz } from '../backend/modulos/voz'

const IDOSO = 'pm_alex@tom-2@vel0.92'
const CRIANCA = 'pm_alex@tom+3'

describe('escolher_voz por faixa', () => {
  const banco = ['pm_alex', CRIANCA, IDOSO]

  it('Criança e adulto: cada faixa recebe a sua voz', () => {
    expect(escolher_voz(banco, 'masculino', [], undefined, 'crianca')).toBe(CRIANCA)
    expect(escolher_voz(banco, 'masculino', [], undefined, 'adulto')).toBe('pm_alex')
    expect(escolher_voz(banco, 'masculino', [], undefined, 'idoso')).toBe(IDOSO)
  })

  it('sem faixa (null/undefined) vale adulto', () => {
    expect(escolher_voz(banco, 'masculino', [])).toBe('pm_alex')
    expect(escolher_voz(banco, 'masculino', [], undefined, null)).toBe('pm_alex')
  })

  it('adulto nunca recebe voz de criança ou idoso, mesmo com várias no banco', () => {
    const b = [CRIANCA, 'pm_alex@tom+5', IDOSO, 'pm_santa', 'pm_alex']
    for (let n = 0; n < 6; n++) {
      const em_uso = Array(n).fill('pm_alex')
      expect(['pm_alex', 'pm_santa']).toContain(escolher_voz(b, 'masculino', em_uso))
    }
  })

  it('sem voz da faixa, cai nas adultas do gênero', () => {
    expect(escolher_voz(['pm_alex', 'pf_dora'], 'masculino', [], undefined, 'crianca')).toBe('pm_alex')
  })

  it('sem gênero ou gênero sem voz: banco inteiro da faixa, senão adultas', () => {
    expect(escolher_voz(banco, null, [], undefined, 'crianca')).toBe(CRIANCA)
    expect(escolher_voz(['pm_alex', CRIANCA], 'feminino', [], undefined, 'crianca')).toBe(CRIANCA)
    expect(escolher_voz(['pm_alex', CRIANCA], null, [])).toBe('pm_alex')
  })

  it('rodízio e narrador seguem iguais dentro da faixa', () => {
    const b = ['pf_dora', 'pf_ana', 'pf_dora@tom+5']
    expect(escolher_voz(b, 'feminino', ['pf_dora'])).toBe('pf_ana')
    expect(escolher_voz(b, 'feminino', [], 'pf_dora')).toBe('pf_ana')
    expect(escolher_voz([], 'feminino', [])).toBeNull()
  })
})
