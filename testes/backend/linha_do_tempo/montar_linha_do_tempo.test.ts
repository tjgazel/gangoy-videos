// narracao-primeiro · 4.2 · Montagem da linha do tempo pela narração e pendências.
import { describe, expect, it } from 'vitest'
import { montar_linha_do_tempo, type CenaParaMontar } from '../../../backend/linha_do_tempo/montar_linha_do_tempo'
import { pendencias_narracao } from '../../../backend/linha_do_tempo/pendencias_narracao'
import { esquema_linha_do_tempo } from '../../../compartilhado/contratos/linha_do_tempo'
import { escolher_movimento } from '../../../backend/midia/ken_burns'

const estilo = { fonte: 'Inter', cor_texto: '#fff', cor_destaque: '#ffd400', posicao: 'baixo' as const, max_palavras: 4 }
const opcoes = { duracao_cena_s: 5, estilo_legenda: estilo }

function cena(numero: number, duracao_s: number | null, extra: Partial<CenaParaMontar> = {}): CenaParaMontar {
  return {
    cena_id: `c${numero}`,
    numero,
    texto_falado: duracao_s === null ? null : `fala ${numero}`,
    audio: duracao_s === null ? null : {
      arquivo: `cenas/${numero}/audio.wav`,
      duracao_s,
      palavras: [{ texto: 'fala', inicio: 0, fim: 0.4 }, { texto: String(numero), inicio: 0.5, fim: 0.9 }],
    },
    imagem: `cenas/${numero}/imagem.png`,
    video: null,
    ...extra,
  }
}

function itens(linha: ReturnType<typeof montar_linha_do_tempo>, tipo: string) {
  const t = linha.trilhas.find((x) => x.tipo === tipo)
  return (t?.itens ?? []) as { inicio_s: number; fim_s: number; cena_id: string; visual?: any }[]
}

describe('montar_linha_do_tempo', () => {
  it('3 cenas de 2,0/3,0/1,5 s ficam em [0;2,4], [2,4;5,8], [5,8;7,7]', () => {
    const linha = montar_linha_do_tempo([cena(1, 2), cena(2, 3), cena(3, 1.5)], opcoes)
    expect(esquema_linha_do_tempo.safeParse(linha).success).toBe(true)
    const cenas = itens(linha, 'cenas').map((i) => [i.inicio_s, i.fim_s])
    expect(cenas).toEqual([[0, 2.4], [2.4, 5.8], [5.8, 7.7]])
    expect(itens(linha, 'narracao').map((i) => i.inicio_s)).toEqual([0, 2.4, 5.8])
    expect(itens(linha, 'narracao').map((i) => i.fim_s)).toEqual([2, 5.4, 7.3])
    expect(linha.duracao_s).toBe(7.7)
    expect(linha.fps).toBe(30)
  })

  it('cena sem fala ocupa a duração de cena e não tem narração', () => {
    const linha = montar_linha_do_tempo([cena(1, 2), cena(2, null), cena(3, 1.5)], opcoes)
    const cenas = itens(linha, 'cenas')
    expect(cenas[1].fim_s - cenas[1].inicio_s).toBeCloseTo(5, 6)
    expect(itens(linha, 'narracao').map((i) => i.cena_id)).toEqual(['c1', 'c3'])
    expect(cenas[2].inicio_s).toBeCloseTo(7.4, 6)
  })

  it('visuais: video com congelar_final, imagem com movimento por seed, espera', () => {
    const linha = montar_linha_do_tempo(
      [
        cena(1, 7, { video: { arquivo: 'cenas/1/video.mp4', duracao_s: 4 } }),
        cena(2, 3),
        cena(3, 1.5, { imagem: null }),
      ],
      opcoes,
    )
    const v = itens(linha, 'cenas').map((i) => i.visual)
    expect(v[0]).toEqual({ tipo: 'video', arquivo: 'cenas/1/video.mp4', congelar_final: true })
    expect(v[1]).toEqual({ tipo: 'imagem', arquivo: 'cenas/2/imagem.png', movimento: escolher_movimento('c2') })
    expect(v[2]).toEqual({ tipo: 'espera', numero: 3 })
  })

  it('video mais longo que a cena não congela; legenda usa tempos absolutos', () => {
    const linha = montar_linha_do_tempo([cena(1, 2), cena(2, 3, { video: { arquivo: 'v.mp4', duracao_s: 9 } })], opcoes)
    expect(itens(linha, 'cenas')[1].visual.congelar_final).toBe(false)
    const leg = itens(linha, 'legenda') as any[]
    expect(leg.find((i) => i.cena_id === 'c2').palavras[0].inicio_s).toBeCloseTo(2.4, 6)
  })
})

describe('pendencias_narracao', () => {
  it('cita a cena sem áudio e a cena sem palavras', () => {
    const c1 = cena(1, 2)
    const c2 = cena(2, 3, { audio: null })
    const c3 = cena(3, 1.5)
    c3.audio!.palavras = null
    const p = pendencias_narracao([c1, c2, c3])
    expect(p).toHaveLength(2)
    expect(p[0]).toMatchObject({ cena_id: 'c2', numero: 2 })
    expect(p[0].motivo).toMatch(/voz/)
    expect(p[1]).toMatchObject({ cena_id: 'c3', numero: 3 })
    expect(p[1].motivo).toMatch(/palavras/)
  })

  it('cena sem fala não é pendência', () => {
    expect(pendencias_narracao([cena(1, null), cena(2, 1)])).toEqual([])
  })
})
