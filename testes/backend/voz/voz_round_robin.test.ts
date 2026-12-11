// projetos-e-cast · T-1.3 · Escolha de voz por gênero (voz.ts, função pura).
// voz-exclusiva-personagem · 1.1 · Primeira candidata livre do mesmo gênero e faixa, sem rodízio;
// sem candidata, null. `pendencias_voz` lista os personagens sem voz no modo "personagens".
import { describe, expect, it } from 'vitest'
import { escolher_voz, pendencias_voz, type VozBanco } from '../../../backend/voz/voz'

const voz = (id: string, genero: VozBanco['genero']): VozBanco => ({ id: `voxcpm/${id}`, genero, faixa_etaria: 'adulto' })

describe('escolher_voz', () => {
  const banco = [voz('dora', 'feminino'), voz('ana', 'feminino'), voz('alex', 'masculino')]

  it('feminino: primeira livre na ordem do banco', () => {
    expect(escolher_voz(banco, 'feminino', [])).toBe('voxcpm/dora')
    expect(escolher_voz(banco, 'feminino', ['voxcpm/dora'])).toBe('voxcpm/ana')
  })

  // vozes-ampliadas · 3.1 · D8: sem livre, a menos usada; empate pela ordem do catálogo.
  it('sem livre, reaproveita a menos usada; empate pela ordem do catálogo', () => {
    expect(escolher_voz(banco, 'feminino', ['voxcpm/dora', 'voxcpm/ana'])).toBe('voxcpm/dora')
    expect(escolher_voz(banco, 'feminino', ['voxcpm/dora', 'voxcpm/ana', 'voxcpm/dora'])).toBe('voxcpm/ana')
    expect(escolher_voz(banco, 'feminino', ['voxcpm/dora', 'voxcpm/ana', 'voxcpm/dora', 'voxcpm/ana'])).toBe('voxcpm/dora')
  })

  it('o quinto adulto do mesmo gênero com 4 vozes recebe a primeira repetida', () => {
    const quatro = ['m1', 'm2', 'm3', 'm4'].map((n) => voz(n, 'masculino'))
    const em_uso = quatro.map((v) => v.id)
    expect(escolher_voz(quatro, 'masculino', em_uso)).toBe('voxcpm/m1')
  })

  it('reaproveitar respeita faixa, gênero e narrador', () => {
    const b: VozBanco[] = [
      { id: 'voxcpm/a', genero: 'feminino', faixa_etaria: 'adulto' },
      { id: 'voxcpm/n', genero: 'feminino', faixa_etaria: 'adulto' },
      { id: 'voxcpm/c', genero: 'feminino', faixa_etaria: 'crianca' },
    ]
    expect(escolher_voz(b, 'feminino', ['voxcpm/a'], 'voxcpm/n')).toBe('voxcpm/a')
    expect(escolher_voz(b, 'feminino', ['voxcpm/c'], undefined, 'idoso')).toBeNull()
    expect(escolher_voz(b, 'masculino', ['voxcpm/a'])).toBeNull()
  })

  it('vozes em uso fora dos candidatos não atrapalham', () => {
    expect(escolher_voz(banco, 'feminino', ['voxcpm/alex', 'pf_dora'])).toBe('voxcpm/dora')
  })

  it('a voz do narrador do projeto fica fora; se era a única, null', () => {
    expect(escolher_voz(banco, 'feminino', [], 'voxcpm/dora')).toBe('voxcpm/ana')
    expect(escolher_voz(banco, 'feminino', ['voxcpm/ana'], 'voxcpm/dora')).toBe('voxcpm/ana')
    expect(escolher_voz([voz('dora', 'feminino')], 'feminino', [], 'voxcpm/dora')).toBeNull()
  })

  it('narrador de outro gênero não muda a escolha', () => {
    expect(escolher_voz(banco, 'feminino', [], 'voxcpm/alex')).toBe('voxcpm/dora')
    expect(escolher_voz(banco, 'feminino', ['voxcpm/dora'], 'voxcpm/alex')).toBe('voxcpm/ana')
  })

  it('narrador antigo (id legado) não atrapalha', () => {
    expect(escolher_voz(banco, 'masculino', [], 'pf_dora')).toBe('voxcpm/alex')
  })

  it('narrador padrão nunca é escolhido, nem como única voz do gênero', () => {
    const so_narradora = [voz('padrao-narrador_f', 'feminino'), voz('alex', 'masculino')]
    expect(escolher_voz(so_narradora, 'feminino', [])).toBeNull()
    expect(escolher_voz(so_narradora, 'feminino', ['voxcpm/padrao-narrador_f'])).toBeNull()
  })

  it('banco vazio ou sem gênero devolve null', () => {
    expect(escolher_voz([], 'feminino', [])).toBeNull()
    expect(escolher_voz(banco, null, [])).toBeNull()
  })
})

describe('pendencias_voz', () => {
  const personagens = [
    { nome: 'Ana', voz: 'voxcpm/a' },
    { nome: 'Bia', voz: null },
    { nome: 'Caio', voz: '' },
    { nome: 'Davi', voz: '   ' },
  ]

  it('modo personagens: nomes dos personagens sem voz, na ordem recebida', () => {
    expect(pendencias_voz(personagens, 'personagens')).toEqual(['Bia', 'Caio', 'Davi'])
  })

  it('modo narrado: nunca há pendência', () => {
    expect(pendencias_voz(personagens, 'narrado')).toEqual([])
  })

  it('todos com voz ou sem personagens: lista vazia', () => {
    expect(pendencias_voz([{ nome: 'Ana', voz: 'voxcpm/a' }], 'personagens')).toEqual([])
    expect(pendencias_voz([], 'personagens')).toEqual([])
  })
})
