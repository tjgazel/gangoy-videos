// projetos-e-cast · 3.1 · Contrato do enredo: `duracao_s` (3 a 6) por cena e `personagens` opcional (D-4).
import { describe, expect, it } from 'vitest'
import { validar_enredo } from '../../../backend/roteiro/esquema_enredo'
import type { ResultadoValidacao } from '../../../backend/nucleo/validar'

function campos(r: ResultadoValidacao<unknown>): string[] {
  return r.valido ? [] : r.problemas.map((p) => p.campo)
}

function enredo(cena: Record<string, unknown> = {}, raiz: Record<string, unknown> = {}) {
  return {
    ok: true,
    enredo: 'Texto.',
    cenas: [{ ordem: 1, descricao: 'Cena 1', texto_fala: 'Fala.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 4, ...cena }],
    ...raiz,
  }
}

describe('contratos_enredo_cast', () => {
  it('aceita duracao_s 4 e personagens com gênero', () => {
    const r = validar_enredo(
      enredo({}, { personagens: [{ nome: 'Ana', descricao_visual: 'mulher ruiva', genero: 'feminino' }] }),
    )
    expect(r.valido).toBe(true)
    if (r.valido) {
      expect(r.valor.cenas[0].duracao_s).toBe(4)
      expect(r.valor.personagens[0].genero).toBe('feminino')
    }
  })

  it('aceita genero nulo', () => {
    const r = validar_enredo(enredo({}, { personagens: [{ nome: 'Ana', descricao_visual: 'x', genero: null }] }))
    expect(r.valido).toBe(true)
  })

  it('sem personagens, o valor vira []', () => {
    const r = validar_enredo(enredo())
    expect(r.valido).toBe(true)
    if (r.valido) expect(r.valor.personagens).toEqual([])
  })

  it('rejeita duracao_s 13 citando o campo', () => {
    const r = validar_enredo(enredo({ duracao_s: 13 }))
    expect(r.valido).toBe(false)
    expect(campos(r)).toContain('cenas.0.duracao_s')
  })

  it('rejeita a falta de duracao_s citando o campo', () => {
    const cena = { ordem: 1, descricao: 'Cena', texto_fala: 'F', falante: 'narrador' }
    const r = validar_enredo({ ok: true, enredo: 'T', cenas: [cena] })
    expect(r.valido).toBe(false)
    expect(campos(r)).toContain('cenas.0.duracao_s')
  })

  // Gênero fora do esperado não derruba o plano: vira nulo (a voz segue a regra sem gênero).
  it.each([
    ['x', null],
    ['neutro', null],
    [42, null],
    ['Feminina', 'feminino'],
    [' MASCULINO ', 'masculino'],
    ['masculina', 'masculino'],
  ])('normaliza genero %j para %j', (genero, esperado) => {
    const r = validar_enredo(enredo({}, { personagens: [{ nome: 'Ana', descricao_visual: 'x', genero }] }))
    expect(r.valido).toBe(true)
    if (r.valido) expect(r.valor.personagens[0].genero).toBe(esperado)
  })

  it('genero ausente vira nulo', () => {
    const r = validar_enredo(enredo({}, { personagens: [{ nome: 'Espírito do mar', descricao_visual: 'luz azul' }] }))
    expect(r.valido).toBe(true)
    if (r.valido) expect(r.valor.personagens[0].genero).toBeNull()
  })

  it('nome vazio continua recusado', () => {
    const r = validar_enredo(enredo({}, { personagens: [{ nome: '', descricao_visual: 'x', genero: 'neutro' }] }))
    expect(r.valido).toBe(false)
    expect(campos(r)).toContain('personagens.0.nome')
  })

  it('prompt_visual é opcional, até 400 caracteres', () => {
    expect(validar_enredo(enredo({ prompt_visual: 'a woman walking on a beach, golden light' })).valido).toBe(true)
    expect(validar_enredo(enredo()).valido).toBe(true)
    const r = validar_enredo(enredo({ prompt_visual: 'x'.repeat(401) }))
    expect(r.valido).toBe(false)
    expect(campos(r)).toContain('cenas.0.prompt_visual')
  })
})
