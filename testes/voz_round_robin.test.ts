// projetos-e-cast · T-1.3 · Gênero da voz e round-robin por gênero (voz.ts, funções puras).
import { describe, expect, it } from 'vitest'
import { escolher_voz, genero_da_voz } from '../backend/modulos/voz'

describe('genero_da_voz', () => {
  it('lê o gênero do 2º caractere do id', () => {
    expect(genero_da_voz('pf_dora')).toBe('feminino')
    expect(genero_da_voz('pm_alex')).toBe('masculino')
    expect(genero_da_voz('xx')).toBeNull()
  })
})

describe('escolher_voz', () => {
  const banco = ['pf_dora', 'pf_ana', 'pm_alex']

  it('feminino: round-robin entre as femininas', () => {
    expect(escolher_voz(banco, 'feminino', [])).toBe('pf_dora')
    expect(escolher_voz(banco, 'feminino', ['pf_dora'])).toBe('pf_ana')
    expect(escolher_voz(banco, 'feminino', ['pf_dora', 'pf_ana'])).toBe('pf_dora')
  })

  it('masculino num banco só feminino usa o banco inteiro', () => {
    expect(escolher_voz(['pf_dora', 'pf_ana'], 'masculino', [])).toBe('pf_dora')
    expect(escolher_voz(['pf_dora', 'pf_ana'], 'masculino', ['pf_dora'])).toBe('pf_ana')
  })

  it('sem gênero usa o banco inteiro', () => {
    expect(escolher_voz(banco, null, ['pf_dora'])).toBe('pf_ana')
  })

  it('banco vazio devolve null', () => {
    expect(escolher_voz([], 'feminino', [])).toBeNull()
  })

  it('prefere as vozes pt-BR (prefixo p) quando o banco tem vozes de outros idiomas', () => {
    const misto = ['af', 'af_bella', 'am_adam', 'pf_dora', 'pm_alex', 'pm_santa']
    expect(escolher_voz(misto, 'feminino', [])).toBe('pf_dora')
    expect(escolher_voz(misto, 'masculino', [])).toBe('pm_alex')
    expect(escolher_voz(misto, 'masculino', ['pm_alex'])).toBe('pm_santa')
    expect(escolher_voz(misto, null, [])).toBe('pf_dora')
  })

  it('sem vozes pt-BR usa o banco inteiro', () => {
    expect(escolher_voz(['af_bella', 'am_adam'], 'masculino', [])).toBe('am_adam')
  })

  it('Narrador fora do rodízio: femininas recebem a derivada', () => {
    const b = ['pf_dora', 'pf_dora:60+if_sara:40']
    expect(escolher_voz(b, 'feminino', [], 'pf_dora')).toBe('pf_dora:60+if_sara:40')
    expect(escolher_voz(b, 'feminino', ['pf_dora:60+if_sara:40'], 'pf_dora')).toBe('pf_dora:60+if_sara:40')
  })

  it('Narrador fora do rodízio: banco só com a voz do narrador a mantém', () => {
    expect(escolher_voz(['pf_dora'], 'feminino', [], 'pf_dora')).toBe('pf_dora')
  })

  it('Rodízio dentro do gênero com narrador de outro gênero não muda', () => {
    expect(escolher_voz(banco, 'feminino', [], 'pm_alex')).toBe('pf_dora')
    expect(escolher_voz(banco, 'feminino', ['pf_dora'], 'pm_alex')).toBe('pf_ana')
    expect(escolher_voz(banco, 'feminino', ['pf_dora', 'pf_ana'], 'pm_alex')).toBe('pf_dora')
  })
})
