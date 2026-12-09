// vozes-padrao · 2.1 · Id qualificado e rodízio por gênero e faixa (spec voz-tts — "Rodízio de
// vozes por gênero e faixa", "Resolução da voz da cena" e "Prefixo recusado"; design D5 e D6).
// O único provedor é o VoxCPM2: todo id de voz é `voxcpm/<id>`. Id sem prefixo ou com outro
// prefixo é recusado em pt-BR. `escolher_voz` recebe as vozes com gênero e faixa salvos.
import { describe, expect, it } from 'vitest'
import {
  escolher_voz,
  id_para_assinatura,
  PROVEDORES_VOZ,
  separar_provedor,
  type VozBanco,
} from '../../../backend/voz/voz'
import { VOZES_PADRAO, id_voz_padrao } from '../../../compartilhado/contratos/vozes_padrao'

const padrao: VozBanco[] = VOZES_PADRAO.map((v) => ({
  id: `voxcpm/${id_voz_padrao(v.chave)}`,
  genero: v.genero,
  faixa_etaria: v.faixa_etaria,
}))

describe('separar_provedor', () => {
  it('separa o VoxCPM2 no primeiro /', () => {
    expect(separar_provedor('voxcpm/abc')).toEqual({ provedor: 'voxcpm', id: 'abc' })
    expect(separar_provedor('voxcpm/padrao-adulto_f1')).toEqual({ provedor: 'voxcpm', id: 'padrao-adulto_f1' })
  })

  it('recusa id sem prefixo com mensagem em pt-BR', () => {
    expect(() => separar_provedor('pf_dora')).toThrow('Voz sem o prefixo voxcpm/: pf_dora')
  })

  it('recusa outros prefixos (Kokoro e ElevenLabs saíram)', () => {
    expect(() => separar_provedor('eleven/abc123')).toThrow('Provedor de voz desconhecido: eleven')
    expect(() => separar_provedor('kokoro/pm_alex@tom+3')).toThrow('Provedor de voz desconhecido: kokoro')
  })

  it('PROVEDORES_VOZ tem só o VoxCPM2', () => {
    expect([...PROVEDORES_VOZ]).toEqual(['voxcpm'])
  })
})

describe('id_para_assinatura', () => {
  it('é a identidade: id antigo e id novo dão assinaturas diferentes', () => {
    expect(id_para_assinatura('voxcpm/abc')).toBe('voxcpm/abc')
    expect(id_para_assinatura('pf_dora')).toBe('pf_dora')
  })
})

describe('escolher_voz (voz exclusiva por gênero e faixa)', () => {
  it('três mulheres adultas no mesmo projeto: f1, f2 e a terceira sem voz', () => {
    const narr = 'voxcpm/padrao-narrador_f'
    expect(escolher_voz(padrao, 'feminino', [], narr, 'adulto')).toBe('voxcpm/padrao-adulto_f1')
    expect(escolher_voz(padrao, 'feminino', ['voxcpm/padrao-adulto_f1'], narr)).toBe('voxcpm/padrao-adulto_f2')
    expect(escolher_voz(padrao, 'feminino', ['voxcpm/padrao-adulto_f1', 'voxcpm/padrao-adulto_f2'], narr)).toBeNull()
  })

  it('narradores padrão nunca entram, mesmo com as adultas em uso', () => {
    const em_uso = ['voxcpm/padrao-adulto_f1', 'voxcpm/padrao-adulto_f2']
    expect(escolher_voz(padrao, 'feminino', em_uso, 'voxcpm/padrao-narrador_m')).toBeNull()
  })

  it('narrador do projeto com adulto_m1: o homem novo recebe adulto_m2, nunca padrao-narrador_*', () => {
    const r = escolher_voz(padrao, 'masculino', [], 'voxcpm/padrao-adulto_m1', 'adulto')
    expect(r).toBe('voxcpm/padrao-adulto_m2')
    expect(escolher_voz(padrao, 'masculino', ['voxcpm/padrao-adulto_m2'], 'voxcpm/padrao-adulto_m1')).toBeNull()
  })

  it('criança e idoso recebem vozes da própria faixa', () => {
    expect(escolher_voz(padrao, 'masculino', [], undefined, 'crianca')).toBe('voxcpm/padrao-crianca_m1')
    expect(escolher_voz(padrao, 'masculino', [], undefined, 'idoso')).toBe('voxcpm/padrao-idoso_m1')
    expect(escolher_voz(padrao, 'feminino', ['voxcpm/padrao-crianca_f1'], undefined, 'crianca')).toBe('voxcpm/padrao-crianca_f2')
  })

  it('menino criança com banco só de adultos fica sem voz', () => {
    const b: VozBanco[] = [
      { id: 'voxcpm/h', genero: 'masculino', faixa_etaria: 'adulto' },
      { id: 'voxcpm/m', genero: 'feminino', faixa_etaria: 'adulto' },
    ]
    expect(escolher_voz(b, 'masculino', [], undefined, 'crianca')).toBeNull()
  })

  it('voz sem faixa salva conta como adulta; personagem sem faixa também', () => {
    const b: VozBanco[] = [{ id: 'voxcpm/x', genero: 'masculino', faixa_etaria: null }]
    expect(escolher_voz(b, 'masculino', [])).toBe('voxcpm/x')
    expect(escolher_voz(b, 'masculino', [], undefined, null)).toBe('voxcpm/x')
    expect(escolher_voz(b, 'masculino', [], undefined, 'adulto')).toBe('voxcpm/x')
  })

  it('gênero sem voz não cai em outro gênero; sem gênero, null', () => {
    const so_fem: VozBanco[] = [
      { id: 'voxcpm/a', genero: 'feminino', faixa_etaria: 'adulto' },
      { id: 'voxcpm/b', genero: 'feminino', faixa_etaria: 'adulto' },
    ]
    expect(escolher_voz(so_fem, 'masculino', [])).toBeNull()
    expect(escolher_voz(so_fem, null, ['voxcpm/a'])).toBeNull()
  })

  it('voz do usuário feminina idosa é escolhida para a avó', () => {
    const b: VozBanco[] = [{ id: 'voxcpm/vo', genero: 'feminino', faixa_etaria: 'idoso' }]
    expect(escolher_voz(b, 'feminino', [], undefined, 'idoso')).toBe('voxcpm/vo')
  })

  it('banco só com a voz do narrador fica sem voz; banco vazio devolve null', () => {
    const b: VozBanco[] = [{ id: 'voxcpm/n', genero: 'feminino', faixa_etaria: 'adulto' }]
    expect(escolher_voz(b, 'feminino', [], 'voxcpm/n')).toBeNull()
    expect(escolher_voz([], 'feminino', [])).toBeNull()
  })

  it('é determinística para o mesmo banco e o mesmo projeto', () => {
    const a = escolher_voz(padrao, 'masculino', ['voxcpm/padrao-adulto_m1'], 'voxcpm/padrao-narrador_f')
    const b = escolher_voz(padrao, 'masculino', ['voxcpm/padrao-adulto_m1'], 'voxcpm/padrao-narrador_f')
    expect(a).toBe(b)
    expect(a).toBe('voxcpm/padrao-adulto_m2')
  })
})
