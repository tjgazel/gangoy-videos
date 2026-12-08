// vozes-femininas · 3.4 · Lista de vozes por gênero e idioma (D6).
import { describe, expect, it } from 'vitest'
import { etiqueta_idioma, origem_da_voz, vozes_do_seletor } from '../../frontend/src/componentes/voz/ordem_vozes'
import type { Voz } from '../../frontend/src/api'

const v = (id: string, genero: Voz['genero']): Voz => ({ id, nome: id, genero }) as Voz
const BANCO = [
  v('af_heart', 'feminino'),
  v('pf_dora', 'feminino'),
  v('pm_alex', 'masculino'),
  v('pf_dora:60+if_sara:40', 'feminino'),
  v('xx', null),
]
const ids = (l: Voz[]) => l.map((x) => x.id)

describe('vozes_do_seletor', () => {
  it('filtro_e_ordem: gênero filtra, mantém a selecionada e põe pt primeiro', () => {
    // voz-provedores · 2.2: a selecionada de outro gênero vai para o fim (cenário "Filtro e ordem").
    expect(ids(vozes_do_seletor(BANCO, 'feminino', 'pm_alex'))).toEqual([
      'pf_dora', 'pf_dora:60+if_sara:40', 'af_heart', 'pm_alex',
    ])
  })

  it('sem_genero: todas as vozes, pt primeiro', () => {
    expect(ids(vozes_do_seletor(BANCO, null, null))).toEqual([
      'pf_dora', 'pm_alex', 'pf_dora:60+if_sara:40', 'af_heart', 'xx',
    ])
  })

  it('selecionada_do_genero_nao_duplica', () => {
    expect(ids(vozes_do_seletor(BANCO, 'masculino', 'pm_alex'))).toEqual(['pm_alex'])
  })
})

describe('vozes_do_seletor com faixa', () => {
  const f = (id: string, genero: Voz['genero'], faixa_etaria: 'crianca' | 'adulto' | 'idoso'): Voz => ({ id, nome: id, genero, faixa_etaria }) as Voz
  const B = [
    f('pm_alex', 'masculino', 'adulto'),
    f('am_kid', 'masculino', 'crianca'),
    f('pm_mini', 'masculino', 'crianca'),
    f('pf_dora', 'feminino', 'adulto'),
    f('pm_vovo', 'masculino', 'idoso'),
  ]

  it('faixa_crianca: gênero e faixa primeiro (pt antes), depois o resto do gênero', () => {
    expect(ids(vozes_do_seletor(B, 'masculino', null, 'crianca'))).toEqual(['pm_mini', 'am_kid', 'pm_alex', 'pm_vovo'])
  })

  it('faixa_nula_e_adulto', () => {
    expect(ids(vozes_do_seletor(B, 'masculino', null, null))).toEqual(['pm_alex', 'pm_mini', 'pm_vovo', 'am_kid'])
  })

  it('mantem_a_selecionada_de_outro_genero', () => {
    expect(ids(vozes_do_seletor(B, 'masculino', 'pf_dora', 'crianca'))).toContain('pf_dora')
  })
})

describe('origem_da_voz com ajuste de tom', () => {
  it('o "+" do tom não faz a voz virar mistura', () => {
    expect(origem_da_voz(v('pm_alex@tom+3', null)).texto).toBe('Ajuste')
    expect(origem_da_voz(v('kokoro/pf_dora@tom-2@vel0.92', null)).texto).toBe('Ajuste')
    expect(origem_da_voz(v('pf_dora:60+if_sara:40@tom+3', null)).texto).toBe('Mistura')
  })
})

describe('origem_da_voz', () => {
  it('etiquetas_por_origem', () => {
    const ids_teste = ['pf_dora', 'kokoro/pf_dora:60+if_sara:40', 'af_heart', 'kokoro/jf_alpha', 'xx']
    expect(ids_teste.map((id) => etiqueta_idioma(v(id, null)))).toEqual([
      'Português', 'Português', 'Inglês EUA', 'Japonês', 'Outro idioma',
    ])
    expect(ids_teste.map((id) => origem_da_voz(v(id, null)).tipo)).toEqual([
      'original', 'mistura', 'original', 'original', 'original',
    ])
    expect(origem_da_voz(v('eleven/abc', null)).texto).toBe('Original')
    expect(origem_da_voz({ ...v('eleven/abc', null), origem: 'clonada' }).texto).toBe('Clonada')
  })
})
