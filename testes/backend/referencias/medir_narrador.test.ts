// vozes-das-referencias · 1.3 · Medição do narrador em trechos de fala (design D2; spec estudo-referencias:
// "Medição só de trechos de fala, sem guardar áudio" e "Gênero, idade e sotaque do narrador").
// ffmpeg e medidor falsos: nenhum processo, nenhum áudio real.
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { escolher_trechos, medir_narrador, resumir_medidas } from '../../../backend/referencias/medir_narrador'
import type { ExecutarFfmpeg } from '../../../backend/nucleo/executar_ffmpeg'
import type { MedidasVoz, ResultadoMedicao } from '../../../backend/voz/medidor_voz'

let pasta: string
beforeEach(() => { pasta = mkdtempSync(path.join(os.tmpdir(), 'gangoy-narrador-')) })
afterEach(() => { rmSync(pasta, { recursive: true, force: true }) })

// 40 segmentos de 12 s, um a cada 15 s, em 10 minutos.
const segmentos_longos = Array.from({ length: 40 }, (_, i) => ({ inicio: i * 15, fim: i * 15 + 12 }))
const mfcc = (v: number): number[] => Array.from({ length: 38 }, () => v)
const medida = (f0: number | null, v = 1, variacao: number | null = 3): MedidasVoz => ({ f0_mediana_hz: f0, f0_variacao_st: variacao, mfcc: mfcc(v), duracao_s: 10 })
const ok = (m: MedidasVoz): ResultadoMedicao => ({ estado: 'ok', medidas: m })

function executar_falso(): ExecutarFfmpeg & { chamadas: string[][] } {
  const chamadas: string[][] = []
  const fn = (async (args: string[]) => {
    chamadas.push(args)
    writeFileSync(args[args.length - 1], 'wav')
  }) as unknown as ExecutarFfmpeg & { chamadas: string[][] }
  fn.chamadas = chamadas
  return fn
}

describe('escolher_trechos', () => {
  it('40 segmentos em 10 minutos: 5 trechos de 10 s dentro de fala, em pontos diferentes', () => {
    const t = escolher_trechos(segmentos_longos, 600)
    expect(t).toHaveLength(5)
    for (const x of t) {
      expect(x.duracao_s).toBe(10)
      expect(segmentos_longos.some((s) => x.inicio_s >= s.inicio && x.inicio_s + x.duracao_s <= s.fim)).toBe(true)
    }
    expect(new Set(t.map((x) => x.inicio_s)).size).toBe(5)
    const quintos = new Set(t.map((x) => Math.floor((x.inicio_s / 600) * 5)))
    expect(quintos.size).toBe(5)
  })

  it('sem segmentos, nenhum trecho; segmento curto isolado (menos de 3 s) é ignorado', () => {
    expect(escolher_trechos([], 60)).toEqual([])
    expect(escolher_trechos([{ inicio: 5, fim: 6.5 }], 60)).toEqual([])
  })

  it('segmentos curtos e contíguos formam um trecho de até 10 s; o trecho não passa do fim do vídeo', () => {
    const curtos = [{ inicio: 0, fim: 4 }, { inicio: 4.2, fim: 8 }, { inicio: 8.3, fim: 14 }]
    expect(escolher_trechos(curtos, 600)).toEqual([{ inicio_s: 0, duracao_s: 10 }])
    expect(escolher_trechos([{ inicio: 55, fim: 70 }], 60)).toEqual([{ inicio_s: 55, duracao_s: 5 }])
  })
})

describe('resumir_medidas', () => {
  it('altura = mediana das medianas; timbre = média dos MFCC; variação = mediana', () => {
    const r = resumir_medidas([medida(115, 1, 2), medida(118, 3, 4), medida(120, 5, 6)])
    expect(r.altura_hz).toBe(118)
    expect(r.timbre).toEqual(mfcc(3))
    expect(r.variacao_st).toBe(4)
    expect(r.trechos).toBe(3)
  })

  it('duas vozes (110, 115 e 220 Hz): altura, variação e timbre ficam nulos', () => {
    const r = resumir_medidas([medida(110), medida(115), medida(220)])
    expect(r).toMatchObject({ altura_hz: null, variacao_st: null, timbre: null })
  })

  it('menos de 2 trechos medidos: tudo nulo', () => {
    expect(resumir_medidas([medida(120)])).toMatchObject({ altura_hz: null, timbre: null, trechos: 1 })
    expect(resumir_medidas([medida(null), medida(120)])).toMatchObject({ altura_hz: null, trechos: 1 })
  })
})

describe('medir_narrador', () => {
  it('extrai cada trecho em tmp/<video>/narrador, mede e devolve o resumo', async () => {
    const executar = executar_falso()
    const medir = vi.fn(async (wav: string) => { expect(existsSync(wav)).toBe(true); return ok(medida(118)) })
    const r = await medir_narrador({
      executar, medidor: { medir }, video: 'v.mp4', segmentos: segmentos_longos, duracao_s: 600, pasta, signal: new AbortController().signal,
    })
    expect(r).toMatchObject({ altura_hz: 118, trechos: 5 })
    expect(executar.chamadas).toHaveLength(5)
    expect(executar.chamadas[0]).toEqual(expect.arrayContaining(['-ss', '-t', '-ac', '1', '-ar', '16000', 'v.mp4']))
    expect(executar.chamadas.every((a) => a[a.length - 1].startsWith(pasta) && a[a.length - 1].endsWith('.wav'))).toBe(true)
    expect(medir).toHaveBeenCalledTimes(5)
  })

  it('medidor ausente: resultado vazio, sem extrair mais trechos', async () => {
    const executar = executar_falso()
    const medidor = { medir: vi.fn(async (): Promise<ResultadoMedicao> => ({ estado: 'ausente' })) }
    const r = await medir_narrador({ executar, medidor, video: 'v.mp4', segmentos: segmentos_longos, duracao_s: 600, pasta, signal: new AbortController().signal })
    expect(r).toEqual({ altura_hz: null, variacao_st: null, timbre: null, trechos: 0 })
    expect(medidor.medir).toHaveBeenCalledTimes(1)
  })

  it('trecho com erro de medição ou de ffmpeg é pulado; os outros contam', async () => {
    let n = 0
    const medidor = { medir: vi.fn(async (): Promise<ResultadoMedicao> => (++n === 1 ? { estado: 'erro', mensagem: 'x' } : ok(medida(120)))) }
    const r = await medir_narrador({ executar: executar_falso(), medidor, video: 'v.mp4', segmentos: segmentos_longos, duracao_s: 600, pasta, signal: new AbortController().signal })
    expect(r.trechos).toBe(4)
    expect(r.altura_hz).toBe(120)
    const falha: ExecutarFfmpeg = async () => { throw new Error('ffmpeg') }
    const r2 = await medir_narrador({ executar: falha, medidor, video: 'v.mp4', segmentos: segmentos_longos, duracao_s: 600, pasta, signal: new AbortController().signal })
    expect(r2).toEqual({ altura_hz: null, variacao_st: null, timbre: null, trechos: 0 })
  })

  it('cancelamento propaga o erro', async () => {
    const c = new AbortController()
    c.abort()
    await expect(medir_narrador({
      executar: executar_falso(), medidor: { medir: async () => ok(medida(120)) }, video: 'v.mp4', segmentos: segmentos_longos, duracao_s: 600, pasta, signal: c.signal,
    })).rejects.toThrow()
  })
})
