// narracao-primeiro · 4.2 · Pendências da narração (função pura): cena com fala sem voz ou sem tempo das palavras.
import type { PendenciaLinhaDoTempo } from '../../compartilhado/contratos/linha_do_tempo'
import type { CenaParaMontar } from './montar_linha_do_tempo'

export function pendencias_narracao(cenas: CenaParaMontar[]): PendenciaLinhaDoTempo[] {
  const pendencias: PendenciaLinhaDoTempo[] = []
  for (const c of cenas) {
    if (!c.texto_falado?.trim()) continue
    if (!c.audio) {
      pendencias.push({ cena_id: c.cena_id, numero: c.numero, motivo: `Cena ${c.numero}: falta a voz (gere o áudio da fala).` })
    } else if (!c.audio.palavras || c.audio.palavras.length === 0) {
      pendencias.push({
        cena_id: c.cena_id,
        numero: c.numero,
        motivo: `Cena ${c.numero}: falta o tempo das palavras (transcreva as palavras do áudio).`,
      })
    }
  }
  return pendencias
}
