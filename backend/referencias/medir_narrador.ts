// vozes-das-referencias · 1.3 · Medição da voz do narrador de um vídeo estudado (design D2).
// Escolhe até 5 trechos de até 10 s dentro dos segmentos de fala (um por quinto do vídeo), extrai cada um com
// o ffmpeg para WAV 16 kHz mono na pasta temporária do estudo, mede com o medidor de voz e resume em números.
// Os WAVs ficam só em `pasta` (apagada com `tmp/<video>`); da voz sobram texto e números, nunca áudio.
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import type { ExecutarFfmpeg } from '../nucleo/executar_ffmpeg'
import type { MedidasVoz, MedidorVoz } from '../voz/medidor_voz'
import { LIMITES_NARRADOR } from '../../compartilhado/contratos/narrador'

export interface SegmentoDeFala { inicio: number; fim: number }
export interface Trecho { inicio_s: number; duracao_s: number }

export interface MedicaoNarrador {
  altura_hz: number | null
  variacao_st: number | null
  timbre: number[] | null
  trechos: number // trechos medidos com sucesso
}

const VAZIA: MedicaoNarrador = { altura_hz: null, variacao_st: null, timbre: null, trechos: 0 }
const LACUNA_MAX_S = 0.5 // pausa entre segmentos que ainda conta como fala contínua
const TRECHO_MIN_S = 3

const mediana = (v: number[]): number => {
  const o = [...v].sort((a, b) => a - b)
  const m = o.length >> 1
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2
}
const arredondar = (v: number, casas = 1): number => Math.round(v * 10 ** casas) / 10 ** casas

/** Até 5 trechos de até 10 s: em cada quinto do vídeo, o início de segmento com mais fala contínua. */
export function escolher_trechos(segmentos: SegmentoDeFala[], duracao_s: number): Trecho[] {
  const { quantidade, duracao_s: maximo } = LIMITES_NARRADOR.trechos
  const ordenados = [...segmentos].filter((s) => s.fim > s.inicio).sort((a, b) => a.inicio - b.inicio)
  const extensao = (i: number): number => {
    let fim = ordenados[i].fim
    for (let j = i + 1; j < ordenados.length && ordenados[j].inicio - fim <= LACUNA_MAX_S; j++) {
      fim = Math.max(fim, ordenados[j].fim)
      if (fim - ordenados[i].inicio >= maximo) break
    }
    return Math.min(fim - ordenados[i].inicio, maximo, duracao_s - ordenados[i].inicio)
  }
  const trechos: Trecho[] = []
  for (let q = 0; q < quantidade; q++) {
    let melhor: Trecho | null = null
    for (let i = 0; i < ordenados.length; i++) {
      const quinto = Math.min(quantidade - 1, Math.floor((ordenados[i].inicio / duracao_s) * quantidade))
      if (quinto !== q) continue
      const d = extensao(i)
      if (d >= TRECHO_MIN_S && (!melhor || d > melhor.duracao_s)) melhor = { inicio_s: ordenados[i].inicio, duracao_s: d }
    }
    if (melhor) trechos.push(melhor)
  }
  return trechos
}

/** Resumo puro: altura = mediana das medianas; timbre = média dos MFCC; dispersão alta ou poucos trechos zeram tudo. */
export function resumir_medidas(medidas: MedidasVoz[]): MedicaoNarrador {
  const com_altura = medidas.filter((m): m is MedidasVoz & { f0_mediana_hz: number } => typeof m.f0_mediana_hz === 'number')
  const trechos = com_altura.length
  if (trechos < LIMITES_NARRADOR.trechos.minimo) return { ...VAZIA, trechos }
  const alturas = com_altura.map((m) => m.f0_mediana_hz)
  const centro = mediana(alturas)
  if ((Math.max(...alturas) - Math.min(...alturas)) / centro > LIMITES_NARRADOR.dispersao_max) return { ...VAZIA, trechos }
  const tamanho = com_altura[0].mfcc.length
  const timbre = Array.from({ length: tamanho }, (_, k) => arredondar(com_altura.reduce((s, m) => s + m.mfcc[k], 0) / trechos, 4))
  const variacoes = com_altura.map((m) => m.f0_variacao_st).filter((v): v is number => typeof v === 'number')
  return {
    altura_hz: arredondar(centro),
    variacao_st: variacoes.length ? arredondar(mediana(variacoes)) : null,
    timbre,
    trechos,
  }
}

export interface PedidoMedirNarrador {
  executar: ExecutarFfmpeg
  medidor: Pick<MedidorVoz, 'medir'>
  video: string
  segmentos: SegmentoDeFala[]
  duracao_s: number
  pasta: string // tmp/<video>/narrador
  signal: AbortSignal
}

export async function medir_narrador(p: PedidoMedirNarrador): Promise<MedicaoNarrador> {
  const trechos = escolher_trechos(p.segmentos, p.duracao_s)
  if (trechos.length === 0) return { ...VAZIA }
  mkdirSync(p.pasta, { recursive: true })
  const medidas: MedidasVoz[] = []
  for (const [i, t] of trechos.entries()) {
    p.signal.throwIfAborted()
    const wav = path.join(p.pasta, `trecho_${String(i + 1).padStart(2, '0')}.wav`)
    try {
      await p.executar(
        ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(t.inicio_s), '-t', String(t.duracao_s), '-i', p.video, '-vn', '-ac', '1', '-ar', '16000', wav],
        { signal: p.signal },
      )
    } catch (erro) {
      if (p.signal.aborted) throw erro
      continue
    }
    const r = await p.medidor.medir(wav, p.signal)
    if (r.estado === 'ausente') return { ...VAZIA }
    if (r.estado === 'ok') medidas.push(r.medidas)
    else p.signal.throwIfAborted()
  }
  return resumir_medidas(medidas)
}
