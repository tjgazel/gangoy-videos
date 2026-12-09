// projetos-e-cast · T-1.3 · Round-robin por gênero (voz.ts, função pura).
// vozes-padrao · 2.1 · O banco são vozes do VoxCPM2 com gênero e faixa salvos.
import { describe, expect, it } from 'vitest'
import { escolher_voz, type VozBanco } from '../backend/modulos/voz'

const voz = (id: string, genero: VozBanco['genero']): VozBanco => ({ id: `voxcpm/${id}`, genero, faixa_etaria: 'adulto' })

describe('escolher_voz', () => {
  const banco = [voz('dora', 'feminino'), voz('ana', 'feminino'), voz('alex', 'masculino')]

  it('feminino: round-robin entre as femininas', () => {
    expect(escolher_voz(banco, 'feminino', [])).toBe('voxcpm/dora')
    expect(escolher_voz(banco, 'feminino', ['voxcpm/dora'])).toBe('voxcpm/ana')
    expect(escolher_voz(banco, 'feminino', ['voxcpm/dora', 'voxcpm/ana'])).toBe('voxcpm/dora')
  })

  it('vozes em uso fora dos candidatos não contam', () => {
    expect(escolher_voz(banco, 'feminino', ['voxcpm/alex', 'pf_dora'])).toBe('voxcpm/dora')
  })

  it('narrador fora do rodízio quando sobra outro candidato', () => {
    expect(escolher_voz(banco, 'feminino', [], 'voxcpm/dora')).toBe('voxcpm/ana')
    expect(escolher_voz(banco, 'feminino', ['voxcpm/ana'], 'voxcpm/dora')).toBe('voxcpm/ana')
  })

  it('narrador de outro gênero não muda o rodízio', () => {
    expect(escolher_voz(banco, 'feminino', [], 'voxcpm/alex')).toBe('voxcpm/dora')
    expect(escolher_voz(banco, 'feminino', ['voxcpm/dora'], 'voxcpm/alex')).toBe('voxcpm/ana')
  })

  it('narrador antigo (id legado) não atrapalha', () => {
    expect(escolher_voz(banco, 'masculino', [], 'pf_dora')).toBe('voxcpm/alex')
  })

  it('banco vazio devolve null', () => {
    expect(escolher_voz([], 'feminino', [])).toBeNull()
  })
})
