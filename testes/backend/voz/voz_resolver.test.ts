// F3 · T-1 · resolver_voz (função pura, spec voz-tts 'Resolução de voz por projeto e cena'):
//  - R1 modo "narrado"                          → voz do narrador (sempre)
//  - R2 modo "personagens" + falante "narrador" → voz do narrador
//  - R3 modo "personagens" + falante "Ana"      → voz de Ana (voxcpm/alex)
//  - R4 modo "personagens" + falante "Bruno"    → lança "Bruno está sem voz." (voz-exclusiva-personagem 1.3)
//  - R5 modo "personagens" + falante "Zé"       → voz do narrador (desconhecido, defensivo)
// Dados de exemplo: narrador = 'voxcpm/padrao-narrador_f'; Ana voz 'voxcpm/alex'; Bruno voz null.
// vozes-padrao · 2.1: o retorno é o id qualificado `voxcpm/<id>`, como foi gravado.
import { describe, expect, it } from 'vitest'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { resolver_voz, type VozPersonagemInput, type VozProjetoInput } from '../../../backend/voz/voz'

const narrador: VozProjetoInput = { modo_voz: 'narrado', voz_narrador: 'voxcpm/padrao-narrador_f' }
const personagens: VozPersonagemInput[] = [
  { nome: 'Ana', voz: 'voxcpm/alex' },
  { nome: 'Bruno', voz: null },
]

describe('F3 T-1 — resolver_voz (modo × falante × voz do personagem)', () => {
  it('R1 modo "narrado" → voz do narrador, independentemente do falante', () => {
    const projeto = { ...narrador, modo_voz: 'narrado' as const }
    expect(resolver_voz(projeto, personagens, { falante: 'Ana' })).toBe('voxcpm/padrao-narrador_f')
    expect(resolver_voz(projeto, personagens, { falante: 'narrador' })).toBe('voxcpm/padrao-narrador_f')
    expect(resolver_voz(projeto, personagens, { falante: null })).toBe('voxcpm/padrao-narrador_f')
  })

  it('R2 modo "personagens" + falante "narrador" → voz do narrador', () => {
    const projeto = { ...narrador, modo_voz: 'personagens' as const }
    expect(resolver_voz(projeto, personagens, { falante: 'narrador' })).toBe('voxcpm/padrao-narrador_f')
    expect(resolver_voz(projeto, personagens, { falante: null })).toBe('voxcpm/padrao-narrador_f')
    expect(resolver_voz(projeto, personagens, { falante: '   ' })).toBe('voxcpm/padrao-narrador_f')
  })

  it('R3 modo "personagens" + falante "Ana" → voz de Ana (voxcpm/alex)', () => {
    const projeto = { ...narrador, modo_voz: 'personagens' as const }
    expect(resolver_voz(projeto, personagens, { falante: 'Ana' })).toBe('voxcpm/alex')
    expect(resolver_voz(projeto, personagens, { falante: '  Ana  ' })).toBe('voxcpm/alex')
  })

  it('R4 modo "personagens" + falante "Bruno" (sem voz) → lança "Bruno está sem voz.", sem cair no narrador', () => {
    const projeto = { ...narrador, modo_voz: 'personagens' as const }
    let erro: unknown
    try { resolver_voz(projeto, personagens, { falante: '  Bruno ' }) } catch (e) { erro = e }
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).message).toBe('Bruno está sem voz.')
    expect((erro as ErroOperacional).sugestao).toBe('Crie ou escolha uma voz para Bruno na etapa Personagens.')
    // Voz vazia (só espaços) conta como sem voz.
    expect(() => resolver_voz(projeto, [{ nome: 'Bruno', voz: '  ' }], { falante: 'Bruno' })).toThrow('Bruno está sem voz.')
    // No modo "narrado" o personagem sem voz não importa.
    expect(resolver_voz(narrador, personagens, { falante: 'Bruno' })).toBe('voxcpm/padrao-narrador_f')
  })

  it('R5 modo "personagens" + falante "Zé" (desconhecido) → voz do narrador (defensivo)', () => {
    const projeto = { ...narrador, modo_voz: 'personagens' as const }
    expect(resolver_voz(projeto, personagens, { falante: 'Zé' })).toBe('voxcpm/padrao-narrador_f')
  })
})
