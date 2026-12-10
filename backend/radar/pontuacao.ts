// descobrir-canais · 3.1 · Nota "cresce agora" (design D6; spec radar-nichos). Funções puras: sem I/O
// e sem relógio (o instante `agora`, em ms, vem do chamador). Todas as constantes da nota e dos
// limiares do painel ficam aqui, para ajustar depois da verificação com dados reais.
import type { VideoAmostra } from '../../compartilhado/contratos/radar'

const MS_DIA = 86_400_000
const DIAS_MES = 30.44

// Pesos da nota (somam 100); componente sem dado sai e os restantes são renormalizados.
export const PESOS_NOTA = { views_por_inscrito: 40, views_30d: 30, idade: 20, cadencia: 10 } as const
// Peso mínimo presente para haver nota: abaixo disso (ex.: só a idade) um dado só não ranqueia o canal.
// 40 é o que o fallback do yt-dlp costuma ter (views de 30 dias e cadência).
export const PESO_MINIMO_NOTA = 40
export type ComponenteNota = keyof typeof PESOS_NOTA

// Pontos de saturação de cada componente (valor 1).
export const VIEWS_POR_INSCRITO_MAX = 2
// Denominador mínimo da razão views por inscrito: com 1 ou 5 inscritos a razão vira ruído.
export const INSCRITOS_MIN_RAZAO = 100
export const LOG10_VIEWS_30D_MAX = 6
export const MESES_IDADE_MAX = 48
export const VIDEOS_30D_MAX = 4

export const DIAS_RECENTE = 30

// Limiares do painel do nicho (spec "Painel do nicho").
export const MESES_CANAL_NOVO = 12
export const INSCRITOS_PEQUENO_MAX = 50_000
export const VIEWS_POR_INSCRITO_EM_ALTA = 1

export interface EntradaNota {
  inscritos: number | null
  criado_no_youtube: string | null
  amostra: VideoAmostra[]
}

export interface ResultadoNota {
  nota: number | null
  componentes: Partial<Record<ComponenteNota, number>>
  parcial: boolean
}

const limitar = (v: number) => Math.min(Math.max(v, 0), 1)

export function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null
  const o = [...valores].sort((a, b) => a - b)
  const m = Math.floor(o.length / 2)
  return o.length % 2 === 1 ? o[m]! : (o[m - 1]! + o[m]!) / 2
}

export function idade_meses(criado_no_youtube: string | null, agora: number): number | null {
  if (criado_no_youtube === null) return null
  const t = Date.parse(criado_no_youtube)
  return Number.isNaN(t) ? null : Math.max(0, (agora - t) / MS_DIA / DIAS_MES)
}

// Vídeos publicados nos últimos 30 dias; `null` quando nenhum vídeo da amostra tem data.
export function videos_recentes(amostra: VideoAmostra[], agora: number): VideoAmostra[] | null {
  const datados = amostra.filter((v) => v.publicado_em !== null && !Number.isNaN(Date.parse(v.publicado_em)))
  if (datados.length === 0) return null
  return datados.filter((v) => agora - Date.parse(v.publicado_em!) <= DIAS_RECENTE * MS_DIA)
}

export function soma_views(videos: VideoAmostra[]): number {
  return videos.reduce((s, v) => s + (v.views ?? 0), 0)
}

// Mediana das views da amostra dividida pelos inscritos (no mínimo INSCRITOS_MIN_RAZAO); `null` sem inscritos ou sem views.
export function views_por_inscrito(e: Pick<EntradaNota, 'inscritos' | 'amostra'>): number | null {
  if (e.inscritos === null || e.inscritos <= 0) return null
  const med = mediana(e.amostra.flatMap((v) => (v.views === null ? [] : [v.views])))
  return med === null ? null : med / Math.max(e.inscritos, INSCRITOS_MIN_RAZAO)
}

export function calcular_nota(e: EntradaNota, agora: number): ResultadoNota {
  const componentes: Partial<Record<ComponenteNota, number>> = {}
  const vpi = views_por_inscrito(e)
  if (vpi !== null) componentes.views_por_inscrito = limitar(vpi / VIEWS_POR_INSCRITO_MAX)
  const recentes = videos_recentes(e.amostra, agora)
  if (recentes !== null) {
    componentes.views_30d = limitar(Math.log10(soma_views(recentes) + 1) / LOG10_VIEWS_30D_MAX)
    componentes.cadencia = limitar(recentes.length / VIDEOS_30D_MAX)
  }
  const meses = idade_meses(e.criado_no_youtube, agora)
  if (meses !== null) componentes.idade = limitar(1 - meses / MESES_IDADE_MAX)

  const chaves = Object.keys(componentes) as ComponenteNota[]
  const parcial = chaves.length < Object.keys(PESOS_NOTA).length
  const peso_total = chaves.reduce((s, k) => s + PESOS_NOTA[k], 0)
  if (peso_total < PESO_MINIMO_NOTA) return { nota: null, componentes, parcial }
  const pontos = chaves.reduce((s, k) => s + PESOS_NOTA[k] * componentes[k]!, 0)
  return { nota: Math.round((pontos / peso_total) * 100), componentes, parcial }
}
