// voz-provedores · 1.5 · Assinatura canônica e continuidade (spec voz-tts — 'Provedor fixo por
// personagem e papel'; design D1 e D7).
// `pf_dora` e `kokoro/pf_dora` produzem a mesma assinatura (áudio antigo continua válido);
// `eleven/...` produz outra (troca de provedor invalida a cena). `resolver_voz` devolve o id
// qualificado, para novas gravações já saírem no formato `kokoro/<id>` ou `eleven/<id>`.
import { describe, expect, it } from 'vitest'
import { assinatura_voz } from '../backend/modulos/assinatura_cena'
import { resolver_voz, type VozPersonagemInput } from '../backend/modulos/voz'

const personagens: VozPersonagemInput[] = [
  { nome: 'Ana', voz: 'pm_alex' },
  { nome: 'Eva', voz: 'eleven/abc123' },
]

describe('assinatura_voz canônica por provedor', () => {
  it('pf_dora e kokoro/pf_dora dão a mesma assinatura', () => {
    expect(assinatura_voz('Olá, mundo!', 'kokoro/pf_dora')).toBe(assinatura_voz('Olá, mundo!', 'pf_dora'))
  })

  it('o ajuste @tom+3 também casa com o id legado', () => {
    expect(assinatura_voz('Olá', 'kokoro/pf_dora@tom+3')).toBe(assinatura_voz('Olá', 'pf_dora@tom+3'))
  })

  it('eleven/abc123 gera outra assinatura', () => {
    expect(assinatura_voz('Olá', 'eleven/abc123')).not.toBe(assinatura_voz('Olá', 'kokoro/pf_dora'))
    expect(assinatura_voz('Olá', 'eleven/abc123')).not.toBe(assinatura_voz('Olá', 'pf_dora'))
  })
})

describe('resolver_voz devolve o id qualificado', () => {
  it('voz legada do narrador vira kokoro/...', () => {
    const projeto = { modo_voz: 'narrado' as const, voz_narrador: 'pf_dora' }
    expect(resolver_voz(projeto, personagens, { falante: null })).toBe('kokoro/pf_dora')
  })

  it('voz legada do personagem vira kokoro/...', () => {
    const projeto = { modo_voz: 'personagens' as const, voz_narrador: 'kokoro/pf_dora' }
    expect(resolver_voz(projeto, personagens, { falante: 'Ana' })).toBe('kokoro/pm_alex')
  })

  it('preserva eleven/abc123 e id já qualificado', () => {
    const projeto = { modo_voz: 'personagens' as const, voz_narrador: 'kokoro/pf_dora' }
    expect(resolver_voz(projeto, personagens, { falante: 'Eva' })).toBe('eleven/abc123')
    expect(resolver_voz(projeto, personagens, { falante: 'narrador' })).toBe('kokoro/pf_dora')
  })

  it('voz vazia volta como veio (não gera kokoro/ vazio)', () => {
    const projeto = { modo_voz: 'personagens' as const, voz_narrador: '' }
    expect(resolver_voz(projeto, [], { falante: 'narrador' })).toBe('')
    expect(resolver_voz(projeto, [], { falante: 'Zé' })).toBe('')
  })
})

describe('continuidade da cena antiga', () => {
  it('assinatura gravada com id legado continua em dia com a voz qualificada', () => {
    const texto = 'Fala antiga da cena'
    const gravada = assinatura_voz(texto, 'pf_dora')
    const atual = assinatura_voz(
      texto,
      resolver_voz({ modo_voz: 'narrado', voz_narrador: 'kokoro/pf_dora' }, [], { falante: null }),
    )
    expect(atual).toBe(gravada)
  })

  it('trocar o provedor do dono invalida a cena', () => {
    const texto = 'Fala antiga da cena'
    const gravada = assinatura_voz(texto, 'kokoro/pf_dora')
    const atual = assinatura_voz(
      texto,
      resolver_voz({ modo_voz: 'narrado', voz_narrador: 'eleven/abc123' }, [], { falante: null }),
    )
    expect(atual).not.toBe(gravada)
  })
})
