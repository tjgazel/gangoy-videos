// formatos · 4.1 (D2) · Medidas das referências sem IA (spec formatos-serie: "Medidas das referências sem IA"):
// `ppm` = média das palavras por minuto, `duracao_min` = média da duração (min, arredondada) e `promessa_s` = média do
// `primeira_virada.tempo_s` das fichas de vídeo. Cada valor é limitado ao que o contrato do formato aceita; o que não
// tem dado fica de fora (e o Ollama preenche).
import { forma_schema } from '../../compartilhado/contratos/formato'
import type { FichaCanal, FichaVideo } from '../../compartilhado/contratos/referencias'

export interface FichasMedidas {
  videos: FichaVideo[]
  canais: FichaCanal[]
}

/** Caminho do campo medido → valor. */
export type MedidasFormato = Partial<Record<'forma.ppm' | 'forma.duracao_min' | 'forma.promessa_s', number>>

function media(valores: (number | null | undefined)[]): number | null {
  const v = valores.filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

const limitar = (v: number, campo: 'ppm' | 'duracao_min' | 'promessa_s'): number => {
  const { minValue, maxValue } = forma_schema.shape[campo]
  return Math.min(maxValue as number, Math.max(minValue as number, Math.round(v)))
}

export function medir_referencias({ videos, canais }: FichasMedidas): MedidasFormato {
  const ppm = media([...videos.map((v) => v.medidos.palavras_por_minuto), ...canais.map((c) => c.medias.palavras_por_minuto)])
  const duracao_s = media([...videos.map((v) => v.medidos.duracao_s), ...canais.map((c) => c.medias.duracao_s)])
  const promessa = media(videos.map((v) => v.descritos.primeira_virada?.tempo_s))
  const r: MedidasFormato = {}
  if (ppm !== null) r['forma.ppm'] = limitar(ppm, 'ppm')
  if (duracao_s !== null) r['forma.duracao_min'] = limitar(duracao_s / 60, 'duracao_min')
  if (promessa !== null) r['forma.promessa_s'] = limitar(promessa, 'promessa_s')
  return r
}
