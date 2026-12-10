// narracao-primeiro · 5.2 · Legenda queimada palavra a palavra, vista no Player do Remotion.
import { render, waitFor } from '@testing-library/react'
import { Player } from '@remotion/player'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EstiloLegenda, ItemLegenda } from '@compartilhado/contratos/linha_do_tempo'
import { LegendaPalavras } from '@compartilhado/video/legenda_palavras'
import { familia_fonte } from '@compartilhado/video/familia_fonte'

const FPS = 30
const estilo: EstiloLegenda = {
  fonte: 'Bebas Neue',
  cor_texto: '#FFFFFF',
  cor_destaque: '#F5B700',
  posicao: 'baixo',
  max_palavras: 4,
}
// Bloco em [1; 3] s com 4 palavras de 0,5 s: a 2ª fala em [1,5; 2].
const bloco: ItemLegenda = {
  id: 'l1',
  cena_id: 'c1',
  inicio_s: 1,
  fim_s: 3,
  palavras: ['Era', 'uma', 'vez', 'aqui'].map((texto, i) => ({ texto, inicio_s: 1 + i * 0.5, fim_s: 1.5 + i * 0.5 })),
}

// Cor como o navegador a devolve (happy-dom normaliza `#F5B700` para rgb).
function como_css(cor: string): string {
  const el = document.createElement('span')
  el.style.color = cor
  return el.style.color
}

function montar(quadro: number) {
  const Tela = () => <LegendaPalavras blocos={[bloco]} estilo={estilo} />
  return render(
    <Player
      component={Tela}
      durationInFrames={4 * FPS}
      fps={FPS}
      compositionWidth={1080}
      compositionHeight={1920}
      initialFrame={quadro}
      style={{ width: 270 }}
    />,
  )
}

describe('LegendaPalavras no Player', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('mostra_as_4_palavras_e_destaca_so_a_2a_na_fonte_do_canal', async () => {
    const { container } = montar(Math.round(1.7 * FPS))
    await waitFor(() => expect(container.querySelectorAll('[data-palavra]').length).toBe(4))
    const palavras = Array.from(container.querySelectorAll<HTMLElement>('[data-palavra]'))
    expect(palavras.map((p) => p.textContent)).toEqual(['Era', 'uma', 'vez', 'aqui'])
    const destaque = como_css('#F5B700')
    expect(palavras.map((p) => p.style.color === destaque)).toEqual([false, true, false, false])
    expect(palavras[0].style.color).toBe(como_css('#FFFFFF'))
    const bloco_el = container.querySelector<HTMLElement>('[data-legenda]')!
    expect(bloco_el.style.fontFamily).toContain('Bebas Neue')
    expect(familia_fonte('Bebas Neue')).toContain('Bebas Neue')
  })

  it('fora_de_um_bloco_nada_aparece', async () => {
    const { container } = montar(Math.round(3.5 * FPS))
    await waitFor(() => expect(container.querySelector('[data-legenda-vazia]')).not.toBeNull())
    expect(container.querySelectorAll('[data-palavra]').length).toBe(0)
  })
})
