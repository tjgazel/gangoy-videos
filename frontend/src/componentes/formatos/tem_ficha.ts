// formatos · 5.3 · Mesma regra do servidor (`tem_ficha` do job gerar_formato): canal com ficha do canal ou com vídeo
// selecionado com ficha; vídeo e arquivo com ficha em algum vídeo.
import type { Referencia } from '@compartilhado/contratos/referencias'

export function tem_ficha(ref: Referencia): boolean {
  if (ref.ficha_canal) return true
  return ref.videos.some((v) => v.ficha && (ref.tipo !== 'canal' || v.selecionado))
}
