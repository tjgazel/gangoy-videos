// vozes-padrao · 2.1 · Assinatura pelo id como está (spec voz-tts — "Voz fixa por dono" e
// "Cenas antigas desatualizadas"; design D6). Um id antigo (`pf_dora`, `kokoro/...`) dá outra
// assinatura que o id novo `voxcpm/...`, então a cena com áudio antigo aparece desatualizada.
import { describe, expect, it } from 'vitest'
import { assinatura_voz } from '../../../backend/midia/assinatura_cena'
import { resolver_voz, type VozPersonagemInput } from '../../../backend/voz/voz'

const personagens: VozPersonagemInput[] = [
  { nome: 'Ana', voz: 'voxcpm/padrao-adulto_f1' },
]

describe('assinatura_voz', () => {
  it('o mesmo id dá a mesma assinatura', () => {
    expect(assinatura_voz('Olá', 'voxcpm/padrao-adulto_f1')).toBe(assinatura_voz('Olá', 'voxcpm/padrao-adulto_f1'))
  })

  it('id antigo e id novo dão assinaturas diferentes', () => {
    expect(assinatura_voz('Olá', 'pf_dora')).not.toBe(assinatura_voz('Olá', 'voxcpm/padrao-narrador_f'))
    expect(assinatura_voz('Olá', 'kokoro/pf_dora')).not.toBe(assinatura_voz('Olá', 'pf_dora'))
  })
})

describe('resolver_voz devolve o id como foi gravado', () => {
  it('voz do personagem e do narrador saem iguais', () => {
    const projeto = { modo_voz: 'personagens' as const, voz_narrador: 'voxcpm/padrao-narrador_f' }
    expect(resolver_voz(projeto, personagens, { falante: 'Ana' })).toBe('voxcpm/padrao-adulto_f1')
    expect(resolver_voz(projeto, personagens, { falante: 'narrador' })).toBe('voxcpm/padrao-narrador_f')
  })

  it('id antigo não ganha prefixo (a síntese é que o recusa)', () => {
    const projeto = { modo_voz: 'narrado' as const, voz_narrador: 'pf_dora' }
    expect(resolver_voz(projeto, [], { falante: null })).toBe('pf_dora')
  })

  it('voz vazia volta vazia', () => {
    const projeto = { modo_voz: 'personagens' as const, voz_narrador: '' }
    expect(resolver_voz(projeto, [], { falante: 'Zé' })).toBe('')
  })
})

describe('cena antiga', () => {
  it('trocar a voz do dono invalida a cena', () => {
    const texto = 'Fala antiga da cena'
    const gravada = assinatura_voz(texto, 'pf_dora')
    const atual = assinatura_voz(
      texto,
      resolver_voz({ modo_voz: 'narrado', voz_narrador: 'voxcpm/padrao-narrador_f' }, [], { falante: null }),
    )
    expect(atual).not.toBe(gravada)
  })
})
