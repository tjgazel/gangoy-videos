// vozes-padrao · 4.4 · Lista do seletor (spec telas-projeto — "Lista de vozes por gênero e idioma"):
// vozes padrão primeiro, na ordem de VOZES_PADRAO, depois as do usuário por nome; filtro por gênero
// com a selecionada de outro gênero no fim. Etiquetas "Padrão", "Design", "Clonada" e a faixa.
import { describe, expect, it } from 'vitest'
import {
  etiqueta_faixa, etiqueta_voz, mesma_voz, vozes_do_seletor, type VozSeletor,
} from '@/componentes/voz/ordem_vozes'

const v = (id: string, genero: VozSeletor['genero'], extra: Partial<VozSeletor> = {}): VozSeletor => ({ id, nome: id, genero, ...extra })
const ids = (l: VozSeletor[]) => l.map((x) => x.id)

describe('vozes_do_seletor', () => {
  const BANCO: VozSeletor[] = [
    v('voxcpm/minha_voz', 'feminino', { nome: 'Minha voz', origem: 'design', padrao: false }),
    v('voxcpm/padrao-adulto_f1', 'feminino', { padrao: true }),
    v('voxcpm/padrao-crianca_f1', 'feminino', { padrao: true }),
    v('voxcpm/padrao-adulto_m1', 'masculino', { padrao: true }),
  ]

  it('Filtro e ordem: cenário da spec', () => {
    expect(ids(vozes_do_seletor(BANCO, 'feminino', 'voxcpm/padrao-adulto_m1'))).toEqual([
      'voxcpm/padrao-crianca_f1', 'voxcpm/padrao-adulto_f1', 'voxcpm/minha_voz', 'voxcpm/padrao-adulto_m1',
    ])
  })

  it('sem gênero: todas, padrão na ordem da lista e as do usuário por nome', () => {
    const lista: VozSeletor[] = [
      v('voxcpm/zeca', 'masculino', { nome: 'Zeca', origem: 'clonada' }),
      v('voxcpm/padrao-narrador_f', 'feminino'),
      v('voxcpm/ana', 'feminino', { nome: 'Ana', origem: 'design' }),
      v('voxcpm/padrao-idoso_m1', 'masculino'),
      v('voxcpm/padrao-crianca_m1', 'masculino'),
    ]
    expect(ids(vozes_do_seletor(lista, null, null))).toEqual([
      'voxcpm/padrao-crianca_m1', 'voxcpm/padrao-idoso_m1', 'voxcpm/padrao-narrador_f', 'voxcpm/ana', 'voxcpm/zeca',
    ])
  })

  it('Filtro por idioma: cenário da spec', () => {
    const lista: VozSeletor[] = [
      v('voxcpm/padrao-adulto_f1', 'feminino', { padrao: true, idioma: 'pt' }),
      v('voxcpm/padrao-en_adulto_f1', 'feminino', { padrao: true, idioma: 'en' }),
      v('voxcpm/padrao-en_adulto_f2', 'feminino', { padrao: true, idioma: 'en' }),
      v('voxcpm/minha_voz', 'feminino', { nome: 'Minha voz', origem: 'design', padrao: false, idioma: null }),
    ]
    expect(ids(vozes_do_seletor(lista, null, 'voxcpm/padrao-adulto_f1', 'en'))).toEqual([
      'voxcpm/padrao-en_adulto_f1', 'voxcpm/padrao-en_adulto_f2', 'voxcpm/minha_voz', 'voxcpm/padrao-adulto_f1',
    ])
  })

  it('sem idioma informado, não filtra por idioma', () => {
    const lista: VozSeletor[] = [v('a', null, { idioma: 'pt' }), v('b', null, { idioma: 'en' })]
    expect(ids(vozes_do_seletor(lista, null, null))).toEqual(['a', 'b'])
  })

  it('selecionada do próprio gênero não duplica', () => {
    expect(ids(vozes_do_seletor(BANCO, 'masculino', 'voxcpm/padrao-adulto_m1'))).toEqual(['voxcpm/padrao-adulto_m1'])
  })
})

describe('etiquetas', () => {
  it('Padrão pela flag ou pelo id; Design e Clonada pela origem', () => {
    expect(etiqueta_voz(v('voxcpm/padrao-idoso_m1', 'masculino', { padrao: true, origem: 'design' }))).toBe('Padrão')
    expect(etiqueta_voz(v('voxcpm/padrao-idoso_m1', 'masculino'))).toBe('Padrão')
    expect(etiqueta_voz(v('voxcpm/lia', 'feminino', { origem: 'design', padrao: false }))).toBe('Design')
    expect(etiqueta_voz(v('voxcpm/eu', 'feminino', { origem: 'clonada', padrao: false }))).toBe('Clonada')
  })

  it('faixa: Criança, Adulto ou Idoso; sem faixa, nada', () => {
    expect(etiqueta_faixa(v('a', null, { faixa_etaria: 'crianca' }))).toBe('Criança')
    expect(etiqueta_faixa(v('a', null, { faixa_etaria: 'adulto' }))).toBe('Adulto')
    expect(etiqueta_faixa(v('a', null, { faixa_etaria: 'idoso' }))).toBe('Idoso')
    expect(etiqueta_faixa(v('a', null))).toBeNull()
  })

  it('mesma_voz compara o id com e sem o prefixo voxcpm/', () => {
    expect(mesma_voz('padrao-adulto_f1', 'voxcpm/padrao-adulto_f1')).toBe(true)
    expect(mesma_voz('voxcpm/lia', 'voxcpm/ana')).toBe(false)
    expect(mesma_voz(null, 'voxcpm/ana')).toBe(false)
  })
})

describe('vozes_do_seletor · voz da série (vozes-automaticas 4.4)', () => {
  const lista: VozSeletor[] = [
    v('voxcpm/padrao-adulto_f1', 'feminino', { padrao: true }),
    v('voxcpm/geral', 'feminino', { origem: 'design', padrao: false, projeto_id: null }),
    v('voxcpm/da_a', 'feminino', { origem: 'design', padrao: false, projeto_id: 'A' }),
  ]

  it('voz da série A aparece em A e não em B', () => {
    expect(ids(vozes_do_seletor(lista, null, null, null, 'A'))).toContain('voxcpm/da_a')
    expect(ids(vozes_do_seletor(lista, null, null, null, 'B'))).toEqual(['voxcpm/padrao-adulto_f1', 'voxcpm/geral'])
  })

  it('a voz selecionada de outra série continua na lista, no fim', () => {
    expect(ids(vozes_do_seletor(lista, null, 'voxcpm/da_a', null, 'B')).at(-1)).toBe('voxcpm/da_a')
  })

  it('sem série informada (Gerenciar vozes) lista todas', () => {
    expect(ids(vozes_do_seletor(lista, null, null))).toHaveLength(3)
  })
})
