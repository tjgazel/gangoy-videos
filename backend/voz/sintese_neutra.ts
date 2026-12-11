// vozes-automaticas · 3.6 · `sintetizar_neutra` real das referências de timbre (design D3): sintetiza a frase
// neutra do idioma com a voz pelo provedor do VoxCPM2 (GPU da voz), num WAV temporário em `<workspace>/.tmp`.
// Quem recebe o WAV o apaga com `limpar`. Qualquer falha devolve null (a voz fica fora da comparação).
import { mkdirSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import type { ProvedorVoxcpm } from './provedor_voxcpm'
import type { DepsReferenciasTimbre } from './medidas_voz'

export interface DepsSinteseNeutra {
  provedor: Pick<ProvedorVoxcpm, 'sintetizar'>
  workspace: () => string
  gpu_voz: () => string
}

export function criar_sintetizar_neutra(deps: DepsSinteseNeutra): DepsReferenciasTimbre['sintetizar_neutra'] {
  return async (voz_id, _idioma, frase, signal) => {
    const pasta = path.join(deps.workspace(), '.tmp', 'vozes_neutra')
    const wav = path.join(pasta, `${randomUUID()}.wav`)
    const limpar = () => rmSync(wav, { force: true })
    try {
      mkdirSync(pasta, { recursive: true })
      const r = await deps.provedor.sintetizar({ texto: frase, id: voz_id, saida: wav }, deps.gpu_voz(), signal)
      if (!r.ok || !r.caminho) { limpar(); return null }
      return { wav: r.caminho, limpar }
    } catch {
      limpar()
      return null
    }
  }
}
