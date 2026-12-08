// vozes-femininas · D5 · Prévia de voz: cache por voz e um único áudio (tocar uma prévia pausa a anterior).
import { previa_voz } from '../../api'

const cache = new Map<string, string>()
// Tipo mínimo do áudio: este módulo também é compilado pelo tsconfig dos testes, que não tem a lib DOM.
interface AudioMin { src: string; pause(): void; play(): Promise<void> }
let audio: AudioMin | null = null

export function limpar_cache_previas(): void {
  cache.clear()
  audio = null
}

export async function tocar_previa(voz: string): Promise<void> {
  let url = cache.get(voz)
  if (!url) {
    url = URL.createObjectURL(await previa_voz(voz))
    cache.set(voz, url)
  }
  if (!audio) audio = new (globalThis as unknown as { Audio: new () => AudioMin }).Audio()
  audio.pause()
  audio.src = url
  await audio.play()
}
