// voz-provedores · 2.3 · Prévia de voz (design D4): cache por voz + texto e um único áudio
// (tocar uma prévia pausa a anterior).
import { previa_voz } from '../../api'
import { normalizar_id_voz } from './ordem_vozes'

const cache = new Map<string, string>()
// Tipo mínimo do áudio: este módulo também é compilado pelo tsconfig dos testes, que não tem a lib DOM.
interface AudioMin { src: string; pause(): void; play(): Promise<void> }
let audio: AudioMin | null = null

// A voz entra normalizada (com o prefixo `voxcpm/`). O separador é um caractere que não aparece
// em id nem em frase.
function chave_cache(voz: string, texto?: string): string {
  return `${normalizar_id_voz(voz)}\u0000${texto ?? ''}`
}

export function limpar_cache_previas(): void {
  for (const url of cache.values()) URL.revokeObjectURL(url)
  cache.clear()
  audio = null
}

// Sem texto, a API usa a frase padrão; com texto, a prévia fala aquela frase.
export async function tocar_previa(voz: string, texto?: string): Promise<void> {
  const chave = chave_cache(voz, texto)
  let url = cache.get(chave)
  if (!url) {
    const wav = texto === undefined ? await previa_voz(voz) : await previa_voz(voz, texto)
    url = URL.createObjectURL(wav)
    cache.set(chave, url)
  }
  if (!audio) audio = new (globalThis as unknown as { Audio: new () => AudioMin }).Audio()
  audio.pause()
  audio.src = url
  await audio.play()
}
