// descobrir-canais · 3.1 · Nota "cresce agora" (spec radar-nichos: "Nota "cresce agora""). Função pura.
import { describe, expect, it } from 'vitest'
import {
  calcular_nota,
  PESOS_NOTA,
  type EntradaNota,
} from '../../../backend/radar/pontuacao'
import type { VideoAmostra } from '../../../compartilhado/contratos/radar'

const AGORA = Date.parse('2026-12-10T12:00:00Z')
const DIA = 86_400_000

function video(id: string, views: number | null, dias_atras: number): VideoAmostra {
  return {
    video_id: id,
    titulo: id,
    views,
    publicado_em: new Date(AGORA - dias_atras * DIA).toISOString(),
    duracao_s: 600,
    thumbnail: null,
  }
}

// `n` vídeos com a mesma views, espaçados de 2 em 2 dias a partir de ontem.
function amostra_de(n: number, views: number): VideoAmostra[] {
  return Array.from({ length: n }, (_, i) => video(`v${i}`, views, 1 + i * 2))
}

const meses_atras = (m: number) => new Date(AGORA - m * 30.44 * DIA).toISOString()

describe('calcular_nota', () => {
  it('o canal novo em alta vence o grande parado', () => {
    const novo: EntradaNota = { inscritos: 20_000, criado_no_youtube: meses_atras(8), amostra: amostra_de(4, 60_000) }
    const grande: EntradaNota = {
      inscritos: 2_000_000,
      criado_no_youtube: meses_atras(72),
      amostra: [video('a', 80_000, 5), video('b', 80_000, 70), video('c', 80_000, 140)],
    }
    expect(calcular_nota(novo, AGORA).nota!).toBeGreaterThan(calcular_nota(grande, AGORA).nota!)
  })

  it('devolve os componentes normalizados e não marca parcial quando há todos os dados', () => {
    const r = calcular_nota({ inscritos: 20_000, criado_no_youtube: meses_atras(8), amostra: amostra_de(4, 60_000) }, AGORA)
    expect(r.parcial).toBe(false)
    expect(Object.keys(r.componentes).sort()).toEqual(Object.keys(PESOS_NOTA).sort())
    for (const v of Object.values(r.componentes)) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
  })

  it('sem inscritos, o componente sai, os pesos restantes são renormalizados e a nota é parcial', () => {
    const com: EntradaNota = { inscritos: 20_000, criado_no_youtube: meses_atras(8), amostra: amostra_de(4, 60_000) }
    const sem = calcular_nota({ ...com, inscritos: null }, AGORA)
    expect(sem.parcial).toBe(true)
    expect(sem.componentes).not.toHaveProperty('views_por_inscrito')
    // Os outros 3 componentes estão no máximo: renormalizado, a nota chega a 100 (não cai por falta do dado).
    const cheio = calcular_nota({ inscritos: null, criado_no_youtube: meses_atras(0), amostra: amostra_de(4, 10_000_000) }, AGORA)
    expect(cheio.nota).toBe(100)
  })

  it('limites: tudo no máximo dá 100 e tudo no mínimo dá 0', () => {
    const maximo = calcular_nota({ inscritos: 1_000, criado_no_youtube: meses_atras(0), amostra: amostra_de(10, 10_000_000) }, AGORA)
    expect(maximo.nota).toBe(100)
    const minimo = calcular_nota(
      { inscritos: 10_000_000, criado_no_youtube: meses_atras(100), amostra: [video('a', 0, 100)] },
      AGORA,
    )
    expect(minimo.nota).toBe(0)
  })

  it('só com a idade (menos de 40 dos 100 de peso), a nota é nula e parcial: um dado só não ranqueia o canal', () => {
    const r = calcular_nota({ inscritos: 122, criado_no_youtube: meses_atras(3), amostra: [] }, AGORA)
    expect(r.nota).toBeNull()
    expect(r.parcial).toBe(true)
    expect(r.componentes).toHaveProperty('idade')
  })

  it('só com views de 30 dias e cadência (fallback do yt-dlp, 40 de peso), a nota ainda sai', () => {
    const r = calcular_nota({ inscritos: null, criado_no_youtube: null, amostra: amostra_de(4, 60_000) }, AGORA)
    expect(r.nota).not.toBeNull()
    expect(r.parcial).toBe(true)
  })

  it('canal com 1 inscrito não ganha a razão views por inscrito cheia: o denominador é no mínimo 100', () => {
    const minusculo = calcular_nota({ inscritos: 1, criado_no_youtube: meses_atras(0), amostra: amostra_de(2, 10) }, AGORA)
    expect(minusculo.componentes.views_por_inscrito).toBeCloseTo(10 / 100 / 2)
    // Pequeno com views de verdade continua com a razão cheia.
    const em_alta = calcular_nota({ inscritos: 5, criado_no_youtube: meses_atras(1), amostra: amostra_de(4, 5_000) }, AGORA)
    expect(em_alta.componentes.views_por_inscrito).toBe(1)
  })

  it('sem nenhum dado, a nota é nula e parcial', () => {
    const r = calcular_nota({ inscritos: null, criado_no_youtube: null, amostra: [] }, AGORA)
    expect(r).toEqual({ nota: null, componentes: {}, parcial: true })
  })

  it('amostra com vídeos só antigos zera views de 30 dias e cadência (dado existe), sem sair do cálculo', () => {
    const r = calcular_nota({ inscritos: 1_000, criado_no_youtube: meses_atras(6), amostra: [video('a', 500, 200)] }, AGORA)
    expect(r.componentes.views_30d).toBe(0)
    expect(r.componentes.cadencia).toBe(0)
  })
})
