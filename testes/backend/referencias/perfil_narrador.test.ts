// vozes-das-referencias · 2.2 · Perfil do narrador do canal, sem IA (design D4; spec estudo-referencias:
// "Perfil do narrador na ficha do canal").
import { describe, expect, it } from 'vitest'
import { limpar_tom_narrador, resumir_narrador } from '../../../backend/referencias/perfil_narrador'
import type { PerfilNarrador } from '../../../compartilhado/contratos/narrador'

function perfil(p: Partial<PerfilNarrador>): PerfilNarrador {
  return {
    genero: 'masculino', faixa_etaria: 'adulto', altura_hz: 120, variacao_st: 3, ppm_fala: 150, tom: 'grave e calmo',
    sotaque: 'brasileiro', timbre: Array(38).fill(0), trechos: 5, ...p,
  }
}

describe('resumir_narrador', () => {
  it('maioria masculina: gênero, mediana da altura dos vídeos desse gênero e 3 vídeos considerados', () => {
    const r = resumir_narrador([
      perfil({ altura_hz: 110, variacao_st: 2, ppm_fala: 140 }),
      perfil({ altura_hz: 120, variacao_st: 3, ppm_fala: 150 }),
      perfil({ altura_hz: 124, variacao_st: 4, ppm_fala: 160 }),
      perfil({ genero: 'feminino', altura_hz: 205, variacao_st: 9, ppm_fala: 200, tom: 'agudo' }),
    ])
    expect(r).toEqual({
      genero: 'masculino', faixa_etaria: 'adulto', altura_hz: 120, variacao_st: 3, ppm_fala: 150,
      tom: 'grave e calmo', sotaque: 'brasileiro', videos: 3,
    })
  })

  it('canal sem narrador: nulo', () => {
    expect(resumir_narrador([])).toBeNull()
    expect(resumir_narrador([null, undefined, null])).toBeNull()
  })

  it('empate de gênero fica indefinido e sem altura', () => {
    const r = resumir_narrador([perfil({ altura_hz: 110 }), perfil({ genero: 'feminino', altura_hz: 210 })])
    expect(r).toMatchObject({ genero: null, altura_hz: null, videos: 2 })
  })

  it('perfis sem gênero (medidor ausente) só contam por ritmo, tom e sotaque', () => {
    const r = resumir_narrador([
      perfil({ genero: null, altura_hz: null, variacao_st: null, ppm_fala: 130, tom: 'sério' }),
      perfil({ genero: null, altura_hz: null, variacao_st: null, ppm_fala: 150, tom: 'sério' }),
    ])
    expect(r).toMatchObject({ genero: null, altura_hz: null, variacao_st: null, ppm_fala: 140, tom: 'sério', videos: 2 })
  })

  it('tom e sotaque mais frequentes; nulos são ignorados nas médias', () => {
    const r = resumir_narrador([
      perfil({ tom: 'a', sotaque: 'americano', ppm_fala: null }),
      perfil({ tom: 'b', sotaque: 'britanico', ppm_fala: 100 }),
      perfil({ tom: 'b', sotaque: 'britanico', ppm_fala: 120 }),
    ])
    expect(r).toMatchObject({ tom: 'b', sotaque: 'britanico', ppm_fala: 110 })
  })
})

describe('limpar_tom_narrador', () => {
  it('tira números e unidades, mesmo entre parênteses', () => {
    expect(limpar_tom_narrador('Voz grave (117 Hz), ritmo calmo e medido (126 ppm)')).toBe('Voz grave, ritmo calmo e medido')
    expect(limpar_tom_narrador('grave, 117 Hz, calmo')).toBe('grave, calmo')
  })
  it('corta no limite por palavra, sem terminar em preposição, vírgula ou palavra pela metade', () => {
    const r = limpar_tom_narrador('Voz grave e calma, que soa séria mas acessível, estilo do documentário clássico', 50)
    expect(r).toBe('Voz grave e calma, que soa séria mas acessível')
    expect(r.length).toBeLessThanOrEqual(50)
    expect(limpar_tom_narrador('abcdefghij klmnopqrst', 15)).toBe('abcdefghij')
    expect(limpar_tom_narrador('Voz calma. Segunda frase longa demais para caber', 30)).toBe('Voz calma')
  })
  it('o tom do canal sai limpo', () => {
    expect(resumir_narrador([perfil({ tom: 'grave (117 Hz) e calmo' })])?.tom).toBe('grave e calmo')
  })
})
