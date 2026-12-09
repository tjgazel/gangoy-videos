// estudio-base · 4.3 · D6 · Nome da fonte (como em FONTES_TITULOS, gravado na marca) → `font-family` CSS.
// Único lugar que sabe a família registrada por cada pacote @fontsource importado em `main.ts`:
// - @fontsource-variable/inter registra 'Inter Variable' (por isso o mapa existe);
// - @fontsource/jetbrains-mono, bebas-neue, oswald, playfair-display e cinzel (peso 400, estáticos)
//   registram o próprio nome ('JetBrains Mono', 'Bebas Neue', 'Oswald', 'Playfair Display', 'Cinzel').
// Ao trocar um pacote por outro (ex.: estático → variável), ajuste a família aqui.
import type { FonteTitulos } from '@compartilhado/contratos/canal'

const FAMILIA: Record<FonteTitulos, string> = {
  Inter: "'Inter Variable', 'Inter', ui-sans-serif, system-ui, sans-serif",
  'JetBrains Mono': "'JetBrains Mono', ui-monospace, monospace",
  'Bebas Neue': "'Bebas Neue', 'Oswald', sans-serif",
  Oswald: "'Oswald', sans-serif",
  'Playfair Display': "'Playfair Display', Georgia, serif",
  Cinzel: "'Cinzel', Georgia, serif",
}

// Família CSS (com fallbacks) para usar em `style="font-family: …"`.
export function familia_fonte(fonte: string): string {
  return FAMILIA[fonte as FonteTitulos] ?? FAMILIA.Inter
}
