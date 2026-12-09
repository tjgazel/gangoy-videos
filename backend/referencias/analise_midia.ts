// estudar-referencias · D5, D6, D7 · Análise de mídia com o ffmpeg: cortes (cenas), som
// (LUFS, silêncios, trilha) e quadros. Parsers puros sobre as linhas do stderr e funções de
// execução que recebem um `ExecutarFfmpeg` injetado (os testes trocam por um fake).
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import type { ExecutarFfmpeg } from '../nucleo/executar_ffmpeg'

export interface Intervalo {
  inicio_s: number
  fim_s: number
}

export interface PontoMomentaneo {
  t: number // fim da janela, em segundos
  m: number // loudness momentâneo (LUFS)
}

export interface ResultadoCenas {
  planos: Intervalo[]
  duracao_media_plano_s: number
  cortes_por_minuto: number
}

export interface ResultadoEbur128 {
  lufs: number | null
  serie: PontoMomentaneo[]
}

export interface ResultadoSilencio {
  intervalos: Intervalo[]
  silencio_percentual: number
}

export type ResultadoSom = ResultadoEbur128 & ResultadoSilencio

export interface OpcoesAnalise {
  signal?: AbortSignal
}

// Limiares do design D6.
export const FILTRO_CENAS = "select='gt(scene,0.3)',showinfo"
export const FILTRO_SOM = 'ebur128=peak=none,silencedetect=noise=-35dB:d=0.5'
const LIMIAR_TRILHA_LUFS = -45

function arredondar(valor: number, casas: number): number {
  const fator = 10 ** casas
  return Math.round(valor * fator) / fator
}

function numero(texto: string): number {
  return texto === '-inf' ? -Infinity : texto === 'inf' ? Infinity : Number(texto)
}

// `n: 0 pts: 38400 pts_time:3 …` do `showinfo`: cada quadro que passou no `select` é um corte.
// Cortes fora de (0, duração) são ignorados; o último plano vai até a duração.
export function interpretar_cenas(stderr_linhas: string[], duracao_s: number): ResultadoCenas {
  const cortes = new Set<number>()
  for (const linha of stderr_linhas) {
    const achado = /\bn:\s*\d+\s+pts:\s*-?\d+\s+pts_time:\s*(-?[\d.]+(?:e[-+]?\d+)?)/i.exec(linha)
    if (!achado) continue
    const t = Number(achado[1])
    if (Number.isFinite(t) && t > 0 && t < duracao_s) cortes.add(t)
  }
  const limites = [0, ...[...cortes].sort((a, b) => a - b), Math.max(0, duracao_s)]
  const planos: Intervalo[] = []
  for (let i = 0; i < limites.length - 1; i++) planos.push({ inicio_s: limites[i], fim_s: limites[i + 1] })
  const minutos = duracao_s / 60
  return {
    planos,
    duracao_media_plano_s: arredondar(Math.max(0, duracao_s) / planos.length, 2),
    cortes_por_minuto: minutos > 0 ? arredondar(cortes.size / minutos, 2) : 0,
  }
}

// `ebur128`: linhas por janela `t: 0.39 TARGET:-23 LUFS M: -21.8 S: …` e, no fim, o resumo
// (`Summary:` … `I: -22.1 LUFS`). O LUFS integrado vem só do resumo; sem resumo, `null`.
export function interpretar_ebur128(stderr_linhas: string[]): ResultadoEbur128 {
  const serie: PontoMomentaneo[] = []
  let no_resumo = false
  let lufs: number | null = null
  for (const linha of stderr_linhas) {
    const ponto = /\bt:\s*([\d.]+)\s+TARGET:.*?\bM:\s*(-?(?:[\d.]+|inf))/.exec(linha)
    if (ponto) {
      serie.push({ t: Number(ponto[1]), m: numero(ponto[2]) })
      continue
    }
    if (/Parsed_ebur128.*Summary:/.test(linha)) {
      no_resumo = true
      continue
    }
    if (no_resumo && lufs === null) {
      const integrado = /^\s*I:\s*(-?(?:[\d.]+|inf))\s*LUFS/.exec(linha)
      if (integrado) {
        const valor = numero(integrado[1])
        lufs = Number.isFinite(valor) ? valor : null
      }
    }
  }
  return { lufs, serie }
}

// `silencedetect`: `silence_start: 1.99` e `silence_end: 4.00 | silence_duration: …`.
// Silêncio sem fim (o arquivo acabou) vai até a duração.
export function interpretar_silencio(stderr_linhas: string[], duracao_s: number): ResultadoSilencio {
  const intervalos: Intervalo[] = []
  let inicio: number | null = null
  for (const linha of stderr_linhas) {
    const comeco = /silence_start:\s*(-?[\d.]+)/.exec(linha)
    if (comeco) {
      inicio = Math.max(0, Number(comeco[1]))
      continue
    }
    const fim = /silence_end:\s*(-?[\d.]+)/.exec(linha)
    if (fim && inicio !== null) {
      intervalos.push({ inicio_s: inicio, fim_s: Math.min(Number(fim[1]), duracao_s) })
      inicio = null
    }
  }
  if (inicio !== null && inicio < duracao_s) intervalos.push({ inicio_s: inicio, fim_s: duracao_s })
  const total = intervalos.reduce((soma, i) => soma + Math.max(0, i.fim_s - i.inicio_s), 0)
  return {
    intervalos,
    silencio_percentual: duracao_s > 0 ? arredondar(Math.min(100, (100 * total) / duracao_s), 1) : 0,
  }
}

// D6 · % do tempo fora da fala com momentâneo acima de -45 LUFS. Os pontos da série são
// igualmente espaçados (0,1 s), então a contagem de pontos mede o tempo. `null` sem fala medida.
export function percentual_trilha(
  serie_momentanea: PontoMomentaneo[],
  segmentos_fala: Intervalo[],
  duracao_s: number,
): number | null {
  if (segmentos_fala.length === 0) return null
  const fora = serie_momentanea.filter(
    (p) => p.t <= duracao_s && !segmentos_fala.some((s) => p.t >= s.inicio_s && p.t <= s.fim_s),
  )
  if (fora.length === 0) return 0
  const com_som = fora.filter((p) => p.m > LIMIAR_TRILHA_LUFS).length
  return arredondar((100 * com_som) / fora.length, 1)
}

// Até `max` itens distribuídos por igual (o primeiro e o último sempre entram).
function amostrar_por_igual<T>(lista: T[], max: number): T[] {
  if (max <= 0) return []
  if (lista.length <= max) return [...lista]
  if (max === 1) return [lista[0]]
  return Array.from({ length: max }, (_, i) => lista[Math.round((i * (lista.length - 1)) / (max - 1))])
}

// D5 · Um instante no meio de cada plano; acima de `max`, `max` amostrados por igual.
export function escolher_instantes_quadros(planos: Intervalo[], max = 40): number[] {
  const meios = planos.map((p) => arredondar((p.inicio_s + p.fim_s) / 2, 3))
  return amostrar_por_igual(meios, max)
}

export function escolher_miniaturas(instantes: number[], max = 12): number[] {
  return amostrar_por_igual(instantes, max)
}

// Roda o ffmpeg juntando as linhas do stderr.
async function rodar_coletando(executar: ExecutarFfmpeg, args: string[], opcoes: OpcoesAnalise): Promise<string[]> {
  const linhas: string[] = []
  await executar(args, { signal: opcoes.signal, ao_stderr_linha: (linha) => linhas.push(linha) })
  return linhas
}

// Cortes de cena (`select` + `showinfo`, sem áudio, saída nula). A duração vem do chamador
// (ex.: `sondar_duracao`), que já a mede para a ficha.
export async function medir_cenas(
  executar: ExecutarFfmpeg,
  video: string,
  duracao_s: number,
  opcoes: OpcoesAnalise = {},
): Promise<ResultadoCenas> {
  const args = ['-hide_banner', '-nostats', '-i', video, '-vf', FILTRO_CENAS, '-an', '-f', 'null', '-']
  return interpretar_cenas(await rodar_coletando(executar, args, opcoes), duracao_s)
}

// Som numa passada só: `ebur128` e `silencedetect` encadeados no `-af`.
export async function medir_som(
  executar: ExecutarFfmpeg,
  video: string,
  duracao_s: number,
  opcoes: OpcoesAnalise = {},
): Promise<ResultadoSom> {
  const args = ['-hide_banner', '-nostats', '-i', video, '-vn', '-af', FILTRO_SOM, '-f', 'null', '-']
  const linhas = await rodar_coletando(executar, args, opcoes)
  return { ...interpretar_ebur128(linhas), ...interpretar_silencio(linhas, duracao_s) }
}

// Um JPEG por instante (`-ss <t> -i video -frames:v 1`), `quadro_001.jpg`…; com `largura`,
// `scale=<largura>:-2`. Devolve os caminhos na ordem dos instantes.
export async function extrair_quadros(
  executar: ExecutarFfmpeg,
  video: string,
  instantes: number[],
  pasta: string,
  largura?: number,
  opcoes: OpcoesAnalise = {},
): Promise<string[]> {
  mkdirSync(pasta, { recursive: true })
  const arquivos: string[] = []
  for (const [i, t] of instantes.entries()) {
    const arquivo = path.join(pasta, `quadro_${String(i + 1).padStart(3, '0')}.jpg`)
    const escala = largura ? ['-vf', `scale=${largura}:-2`] : []
    await executar(
      ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(t), '-i', video, '-frames:v', '1', ...escala, '-q:v', '3', arquivo],
      { signal: opcoes.signal },
    )
    arquivos.push(arquivo)
  }
  return arquivos
}
