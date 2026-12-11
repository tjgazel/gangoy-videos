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

// O conjunto pt (o do canal pt, D7): as clonadas entram como qualquer voz do banco.
const padrao: VozBanco[] = VOZES_PADRAO.filter((v) => v.idioma === 'pt').map((v) => ({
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
  it('quatro mulheres adultas recebem f1 a f4; a quinta repete a menos usada (f1)', () => {
    const narr = 'voxcpm/padrao-narrador_f'
    const f = (n: number) => `voxcpm/padrao-adulto_f${n}`
    expect(escolher_voz(padrao, 'feminino', [], narr, 'adulto')).toBe(f(1))
    expect(escolher_voz(padrao, 'feminino', [f(1)], narr)).toBe(f(2))
    expect(escolher_voz(padrao, 'feminino', [f(1), f(2)], narr)).toBe(f(3))
    expect(escolher_voz(padrao, 'feminino', [f(1), f(2), f(3)], narr)).toBe(f(4))
    expect(escolher_voz(padrao, 'feminino', [f(1), f(2), f(3), f(4)], narr)).toBe(f(1))
  })

  it('narradores padrão nunca entram, mesmo com as adultas em uso', () => {
    const em_uso = [1, 2, 3, 4].map((n) => `voxcpm/padrao-adulto_f${n}`)
    expect(escolher_voz(padrao, 'feminino', em_uso, 'voxcpm/padrao-narrador_m')).toBe('voxcpm/padrao-adulto_f1')
  })

  it('narrador do projeto com adulto_m1: o homem novo recebe adulto_m2, depois m3 e m4, nunca padrao-narrador_*', () => {
    const narr = 'voxcpm/padrao-adulto_m1'
    expect(escolher_voz(padrao, 'masculino', [], narr, 'adulto')).toBe('voxcpm/padrao-adulto_m2')
    expect(escolher_voz(padrao, 'masculino', ['voxcpm/padrao-adulto_m2'], narr)).toBe('voxcpm/padrao-adulto_m3')
    expect(escolher_voz(padrao, 'masculino', ['voxcpm/padrao-adulto_m2', 'voxcpm/padrao-adulto_m3'], narr)).toBe('voxcpm/padrao-adulto_m4')
    expect(escolher_voz(padrao, 'masculino', ['voxcpm/padrao-adulto_m2', 'voxcpm/padrao-adulto_m3', 'voxcpm/padrao-adulto_m4'], narr)).toBe('voxcpm/padrao-adulto_m2')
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
