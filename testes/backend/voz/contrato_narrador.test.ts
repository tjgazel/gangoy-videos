// vozes-das-referencias · 1.1 · Contrato do narrador (design D1, D3, D6; specs estudo-referencias e checagem-voz).
import { describe, expect, it } from 'vitest'
import { LIMITES_NARRADOR, faixa_alvo, genero_pela_altura, sotaque_do_idioma } from '../../../compartilhado/contratos/narrador'

describe('contrato do narrador', () => {
  it('limiares do gênero: 120 Hz masculino, 165 Hz indefinido, 210 Hz feminino', () => {
    expect(genero_pela_altura(120)).toBe('masculino')
    expect(genero_pela_altura(165)).toBeNull()
    expect(genero_pela_altura(210)).toBe('feminino')
  })

  it('bordas do gênero e valores ausentes ou fora da faixa', () => {
    expect(genero_pela_altura(154.9)).toBe('masculino')
    expect(genero_pela_altura(155)).toBeNull()
    expect(genero_pela_altura(175)).toBe('feminino')
    expect(genero_pela_altura(280)).toBe('feminino')
    expect(genero_pela_altura(281)).toBeNull()
    expect(genero_pela_altura(null)).toBeNull()
  })

  it('sotaque presumido: en americano, pt brasileiro, es nenhum', () => {
    expect(sotaque_do_idioma('en')).toBe('americano')
    expect(sotaque_do_idioma('pt')).toBe('brasileiro')
    expect(sotaque_do_idioma('es')).toBeNull()
    expect(sotaque_do_idioma(null)).toBeNull()
  })

  it('faixa alvo calculada: 120 Hz de homem adulto dá 101 a 143; 80 Hz dá 75 a 95', () => {
    expect(faixa_alvo(120, 'masculino')).toEqual({ min: 101, max: 143 })
    expect(faixa_alvo(80, 'masculino')).toEqual({ min: 75, max: 95 })
  })

  it('sem altura ou sem cruzamento, vale a faixa do gênero', () => {
    expect(faixa_alvo(null, 'feminino')).toEqual({ min: 150, max: 280 })
    expect(faixa_alvo(400, 'masculino')).toEqual({ min: 75, max: 195 })
  })

  it('limites do design D1', () => {
    expect(LIMITES_NARRADOR.trechos).toMatchObject({ quantidade: 5, duracao_s: 10, minimo: 2 })
    expect(LIMITES_NARRADOR.genero).toMatchObject({ masculino_abaixo_de: 155, feminino_de: 175, feminino_ate: 280 })
    expect(LIMITES_NARRADOR.dispersao_max).toBe(0.25)
    expect(LIMITES_NARRADOR.alvo_semitons).toBe(3)
  })
})
