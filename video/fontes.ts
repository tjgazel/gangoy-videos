// narracao-primeiro · 5.2 · Fontes dos títulos do canal no vídeo: as mesmas @fontsource do renderer
// (uma por item de FONTES_TITULOS), empacotadas junto com a composição para o Chrome do render.
import '@fontsource-variable/inter'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/bebas-neue/400.css'
import '@fontsource/oswald/400.css'
import '@fontsource/playfair-display/400.css'
import '@fontsource/cinzel/400.css'
import { familia_fonte } from '../frontend/src/lib/fontes'

export { familia_fonte }

// Resolve quando a fonte está pronta para desenhar (no render, evita quadros com a fonte de reserva).
export async function aguardar_fonte(fonte: string): Promise<void> {
  const fontes = typeof document === 'undefined' ? undefined : document.fonts
  if (!fontes?.load) return
  const familia = familia_fonte(fonte).split(',')[0].trim()
  await fontes.load(`400 48px ${familia}`)
}
