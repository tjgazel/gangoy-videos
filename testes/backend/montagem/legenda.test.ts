// episodio-editavel · 3.1 · Legendas pelo tempo real das cenas (design D6).
import { describe, expect, it } from 'vitest'
import { montar_legendas, para_srt, para_vtt, type CenaLegenda } from '../../../backend/montagem/legenda'

const TEXTO_LONGO = 'A pequena vila de Santa Luzia fica no alto de uma serra, onde o vento sopra forte durante todo o inverno e as crianças descem a ladeira correndo.'
const LIMITE_LINHA = 42

describe('montar_legendas', () => {
  it('Tempos da legenda: cena sem fala não gera legenda e a fala começa no início do clipe', () => {
    const cenas: CenaLegenda[] = [
      { inicio_s: 0, duracao_audio_s: 0, duracao_clipe_s: 4, texto: null },
      { inicio_s: 4, duracao_audio_s: 2.5, duracao_clipe_s: 5, texto: 'Olá, Lia.' },
    ]
    expect(montar_legendas(cenas)).toEqual([{ inicio_s: 4, fim_s: 6.5, linhas: ['Olá, Lia.'] }])
  })

  it('texto nulo, vazio ou só com espaços não gera legenda', () => {
    const cenas: CenaLegenda[] = [
      { inicio_s: 0, duracao_audio_s: 2, duracao_clipe_s: 4, texto: null },
      { inicio_s: 4, duracao_audio_s: 2, duracao_clipe_s: 4, texto: '' },
      { inicio_s: 8, duracao_audio_s: 2, duracao_clipe_s: 4, texto: ' \n\t ' },
    ]
    expect(montar_legendas(cenas)).toEqual([])
  })

  it('Fala longa dividida: 2 legendas seguidas, linhas até 42 caracteres e tempo total de 9 s', () => {
    const legendas = montar_legendas([{ inicio_s: 0, duracao_audio_s: 9, duracao_clipe_s: 9, texto: TEXTO_LONGO }])
    expect(legendas).toHaveLength(2)
    for (const legenda of legendas) {
      expect(legenda.linhas.length).toBeGreaterThanOrEqual(1)
      expect(legenda.linhas.length).toBeLessThanOrEqual(2)
      for (const linha of legenda.linhas) expect(linha.length).toBeLessThanOrEqual(LIMITE_LINHA)
    }
    expect(legendas[0].inicio_s).toBe(0)
    expect(legendas[1].fim_s).toBe(9)
    expect(legendas[0].fim_s).toBe(legendas[1].inicio_s)
    const soma = legendas.reduce((total, l) => total + (l.fim_s - l.inicio_s), 0)
    expect(soma).toBeCloseTo(9, 9)
    // Nenhuma palavra perdida nem reordenada.
    expect(legendas.flatMap((l) => l.linhas).join(' ')).toBe(TEXTO_LONGO)
  })

  it('áudio maior que o clipe é cortado no fim do clipe', () => {
    const legendas = montar_legendas([{ inicio_s: 2, duracao_audio_s: 8, duracao_clipe_s: 5, texto: 'Oi, tudo bem?' }])
    expect(legendas).toEqual([{ inicio_s: 2, fim_s: 7, linhas: ['Oi, tudo bem?'] }])
  })

  it('normaliza espaços e quebras de linha num único espaço', () => {
    const legendas = montar_legendas([{ inicio_s: 0, duracao_audio_s: 2, duracao_clipe_s: 4, texto: '  Olá,\n   Lia.\n' }])
    expect(legendas[0].linhas).toEqual(['Olá, Lia.'])
  })

  it('palavra maior que 42 caracteres não é cortada', () => {
    const longa = 'x'.repeat(45)
    const legendas = montar_legendas([{ inicio_s: 0, duracao_audio_s: 4, duracao_clipe_s: 4, texto: `Veja ${longa} agora.` }])
    const linhas = legendas.flatMap((l) => l.linhas)
    expect(linhas).toContain(longa)
    expect(linhas.join(' ')).toBe(`Veja ${longa} agora.`)
  })
})

describe('para_srt', () => {
  it('formata índice, tempos com vírgula, texto em UTF-8 e linha em branco entre legendas', () => {
    const srt = para_srt(montar_legendas([{ inicio_s: 0, duracao_audio_s: 2, duracao_clipe_s: 3, texto: 'Ação, coração!' }]))
    expect(srt).toBe('1\n00:00:00,000 --> 00:00:02,000\nAção, coração!\n')
  })

  it('separa legendas com uma linha em branco e numera a partir de 1', () => {
    const srt = para_srt([
      { inicio_s: 0, fim_s: 1.0004, linhas: ['Um'] },
      { inicio_s: 3661.5, fim_s: 3662, linhas: ['Dois', 'linha 2'] },
    ])
    expect(srt).toBe('1\n00:00:00,000 --> 00:00:01,000\nUm\n\n2\n01:01:01,500 --> 01:01:02,000\nDois\nlinha 2\n')
  })

  it('sem legendas devolve texto vazio', () => {
    expect(para_srt([])).toBe('')
  })
})

describe('para_vtt', () => {
  it('começa com WEBVTT, usa ponto nos milissegundos e não tem índices', () => {
    const vtt = para_vtt(montar_legendas([
      { inicio_s: 0, duracao_audio_s: 0, duracao_clipe_s: 4, texto: null },
      { inicio_s: 4, duracao_audio_s: 2.5, duracao_clipe_s: 5, texto: 'Olá, Lia.' },
    ]))
    expect(vtt.startsWith('WEBVTT\n\n')).toBe(true)
    expect(vtt).toContain('00:00:04.000 --> 00:00:06.500')
    expect(vtt).toContain('Olá, Lia.')
    expect(vtt).not.toMatch(/^\d+$/m)
  })

  it('sem legendas devolve só o cabeçalho', () => {
    expect(para_vtt([])).toBe('WEBVTT\n\n')
  })
})
