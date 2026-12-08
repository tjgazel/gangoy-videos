// Pares português/inglês dos prompts visuais: hash do par e detecção de par desatualizado.
import { createHash } from 'node:crypto'

export function hash_par(pt: string | null, en: string | null): string {
  return createHash('sha256').update((pt ?? '').trim() + '\u0000' + (en ?? '').trim()).digest('hex')
}

// Falso com os dois lados vazios; verdadeiro com só um preenchido; com os dois, compara com `sinc`.
export function par_desatualizado(pt: string | null, en: string | null, sinc: string | null): boolean {
  const tem_pt = (pt ?? '').trim() !== ''
  const tem_en = (en ?? '').trim() !== ''
  if (!tem_pt && !tem_en) return false
  if (tem_pt !== tem_en) return true
  return sinc === null || sinc !== hash_par(pt, en)
}
