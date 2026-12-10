// narracao-primeiro · 5.1 · Cálculos puros da composição de vídeo (quadro → cena, palavra ativa, Ken Burns).
import { describe, expect, it } from 'vitest'
import type { ItemCena, ItemLegenda, LinhaDoTempo } from '../../../compartilhado/contratos/linha_do_tempo'
import {
  cena_no_quadro,
  duracao_em_quadros,
  legenda_no_quadro,
  palavra_ativa_no_quadro,
  progresso_da_cena,
  transformacao_ken_burns,
} from '../../../compartilhado/video/calculos'

const FPS = 30
const visual = { tipo: 'espera', numero: 1 } as const
const cenas: ItemCena[] = [
  { id: 'c1', cena_id: 'cena-1', inicio_s: 0, fim_s: 2.4, visual },
  { id: 'c2', cena_id: 'cena-2', inicio_s: 2.4, fim_s: 5.8, visual },
]

const linha = { fps: FPS, duracao_s: 5.8 } as LinhaDoTempo

describe('duracao_em_quadros', () => {
  it('5,8 s a 30 fps dá 174 quadros', () => {
    expect(duracao_em_quadros(linha)).toBe(174)
  })
  it('nunca devolve menos de 1', () => {
    expect(duracao_em_quadros({ fps: 30, duracao_s: 0 } as LinhaDoTempo)).toBe(1)
  })
})

describe('cena_no_quadro', () => {
  it('quadro 71 é a cena 1 e o 72 é a cena 2', () => {
    expect(cena_no_quadro(cenas, 71, FPS)?.cena_id).toBe('cena-1')
    expect(cena_no_quadro(cenas, 72, FPS)?.cena_id).toBe('cena-2')
  })
  it('último quadro ainda é a última cena; fora do intervalo não há cena', () => {
    expect(cena_no_quadro(cenas, 173, FPS)?.cena_id).toBe('cena-2')
    expect(cena_no_quadro([], 0, FPS)).toBeNull()
  })
})

const bloco: ItemLegenda = {
  id: 'l1',
  cena_id: 'cena-1',
  inicio_s: 0,
  fim_s: 2,
  palavras: [
    { texto: 'a', inicio_s: 0, fim_s: 0.5 },
    { texto: 'b', inicio_s: 0.5, fim_s: 1 },
    { texto: 'c', inicio_s: 1, fim_s: 1.5 },
    { texto: 'd', inicio_s: 1.5, fim_s: 2 },
  ],
}

describe('palavra ativa e legenda', () => {
  it('quadro 15 (0,5 s) cai na 2ª palavra (índice 1)', () => {
    expect(palavra_ativa_no_quadro(bloco.palavras, 15, FPS)).toBe(1)
    expect(palavra_ativa_no_quadro(bloco.palavras, 14, FPS)).toBe(0)
  })
  it('sem palavra ativa devolve -1', () => {
    expect(palavra_ativa_no_quadro(bloco.palavras, 60, FPS)).toBe(-1)
  })
  it('legenda_no_quadro acha o bloco e nada fora dele', () => {
    expect(legenda_no_quadro([bloco], 20, FPS)?.id).toBe('l1')
    expect(legenda_no_quadro([bloco], 60, FPS)).toBeNull()
  })
})

describe('progresso_da_cena', () => {
  const cena = cenas[0]
  it('vai de 0 a 1 e fica preso nos extremos', () => {
    expect(progresso_da_cena(cena, 0, FPS)).toBe(0)
    expect(progresso_da_cena(cena, 36, FPS)).toBeCloseTo(0.5)
    expect(progresso_da_cena(cena, 500, FPS)).toBe(1)
  })
  it('cena de duração zero dá 0', () => {
    expect(progresso_da_cena({ ...cena, inicio_s: 1, fim_s: 1 }, 30, FPS)).toBe(0)
  })
})

describe('transformacao_ken_burns', () => {
  it('zoom_in vai de 1 a 1,15 sem deslocar', () => {
    expect(transformacao_ken_burns('zoom_in', 0)).toEqual({ escala: 1, x: 0, y: 0 })
    expect(transformacao_ken_burns('zoom_in', 1).escala).toBeCloseTo(1.15)
  })
  it('zoom_out vai de 1,15 a 1', () => {
    expect(transformacao_ken_burns('zoom_out', 0).escala).toBeCloseTo(1.15)
    expect(transformacao_ken_burns('zoom_out', 1).escala).toBeCloseTo(1)
  })
  it('pan_direita mostra primeiro a esquerda e termina na direita (imagem desloca para a esquerda)', () => {
    const ini = transformacao_ken_burns('pan_direita', 0)
    const fim = transformacao_ken_burns('pan_direita', 1)
    expect(ini.escala).toBeCloseTo(1.15)
    expect(ini.x).toBeCloseTo(0.075)
    expect(fim.x).toBeCloseTo(-0.075)
    expect(ini.y).toBe(0)
  })
  it('pan_esquerda é o espelho do pan_direita', () => {
    expect(transformacao_ken_burns('pan_esquerda', 0).x).toBeCloseTo(-0.075)
    expect(transformacao_ken_burns('pan_esquerda', 1).x).toBeCloseTo(0.075)
  })
  it('progresso fora de 0..1 é limitado', () => {
    expect(transformacao_ken_burns('zoom_in', 3).escala).toBeCloseTo(1.15)
  })
})
