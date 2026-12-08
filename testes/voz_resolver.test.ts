// F3 · T-1 · resolver_voz (função pura, spec voz-tts 'Resolução de voz por projeto e cena'):
//  - R1 modo "narrado"                          → voz do narrador (sempre)
//  - R2 modo "personagens" + falante "narrador" → voz do narrador
//  - R3 modo "personagens" + falante "Ana"      → voz de Ana (kokoro/pm_alex)
//  - R4 modo "personagens" + falante "Bruno"    → voz do narrador (Bruno sem voz)
//  - R5 modo "personagens" + falante "Zé"       → voz do narrador (desconhecido, defensivo)
// Dados de exemplo: narrador = 'pf_dora' (legado, sai qualificado); Ana voz 'pm_alex'; Bruno voz null.
// voz-provedores · 1.5: o retorno é sempre o id qualificado (`kokoro/...` ou `eleven/...`).
import { describe, expect, it } from 'vitest'
import { resolver_voz, type VozPersonagemInput, type VozProjetoInput } from '../backend/modulos/voz'

const narrador: VozProjetoInput = { modo_voz: 'narrado', voz_narrador: 'pf_dora' }
const personagens: VozPersonagemInput[] = [
  { nome: 'Ana', voz: 'pm_alex' },
  { nome: 'Bruno', voz: null },
]

describe('F3 T-1 — resolver_voz (modo × falante × voz do personagem)', () => {
  it('R1 modo "narrado" → voz do narrador, independentemente do falante', () => {
    const projeto = { ...narrador, modo_voz: 'narrado' as const }
    expect(resolver_voz(projeto, personagens, { falante: 'Ana' })).toBe('kokoro/pf_dora')
    expect(resolver_voz(projeto, personagens, { falante: 'narrador' })).toBe('kokoro/pf_dora')
    expect(resolver_voz(projeto, personagens, { falante: null })).toBe('kokoro/pf_dora')
  })

  it('R2 modo "personagens" + falante "narrador" → voz do narrador', () => {
    const projeto = { ...narrador, modo_voz: 'personagens' as const }
    expect(resolver_voz(projeto, personagens, { falante: 'narrador' })).toBe('kokoro/pf_dora')
    expect(resolver_voz(projeto, personagens, { falante: null })).toBe('kokoro/pf_dora')
    expect(resolver_voz(projeto, personagens, { falante: '   ' })).toBe('kokoro/pf_dora')
  })

  it('R3 modo "personagens" + falante "Ana" → voz de Ana (pm_alex)', () => {
    const projeto = { ...narrador, modo_voz: 'personagens' as const }
    expect(resolver_voz(projeto, personagens, { falante: 'Ana' })).toBe('kokoro/pm_alex')
    expect(resolver_voz(projeto, personagens, { falante: '  Ana  ' })).toBe('kokoro/pm_alex')
  })

  it('R4 modo "personagens" + falante "Bruno" (sem voz) → voz do narrador', () => {
    const projeto = { ...narrador, modo_voz: 'personagens' as const }
    expect(resolver_voz(projeto, personagens, { falante: 'Bruno' })).toBe('kokoro/pf_dora')
  })

  it('R5 modo "personagens" + falante "Zé" (desconhecido) → voz do narrador (defensivo)', () => {
    const projeto = { ...narrador, modo_voz: 'personagens' as const }
    expect(resolver_voz(projeto, personagens, { falante: 'Zé' })).toBe('kokoro/pf_dora')
  })
})
