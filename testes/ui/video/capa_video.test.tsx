// pacote-publicacao · 4.1 · D7 · Composição da capa vista no Player do Remotion (1280×720).
import { render, waitFor } from '@testing-library/react'
import { Player } from '@remotion/player'
import { describe, expect, it } from 'vitest'
import type { MarcaCanal } from '@compartilhado/contratos/canal'
import { Capa, CAPA_ALTURA, CAPA_LARGURA, type PropsCapa } from '@compartilhado/video/capa'

const marca: MarcaCanal = { cor_principal: '#112233', cor_destaque: '#F5B700', fonte_titulos: 'Bebas Neue', logo: null }

// Cor como o navegador a devolve (happy-dom normaliza `#F5B700` para rgb).
function como_css(cor: string): string {
  const el = document.createElement('span')
  el.style.color = cor
  return el.style.color
}

function montar(props: Partial<PropsCapa> = {}) {
  const completas: PropsCapa = { texto: 'o segredo do farol', marca, fundo_url: 'http://x/fundo.png', logo_url: null, ...props }
  const Tela = () => <Capa {...completas} />
  return render(
    <Player component={Tela} durationInFrames={1} fps={30} compositionWidth={CAPA_LARGURA} compositionHeight={CAPA_ALTURA} style={{ width: 320 }} controls={false} />,
  )
}

describe('Capa no Player', () => {
  it('tem_1280_por_720', () => {
    expect([CAPA_LARGURA, CAPA_ALTURA]).toEqual([1280, 720])
  })

  it('texto_em_maiusculas_na_fonte_dos_titulos_com_a_ultima_palavra_em_destaque', async () => {
    const { container } = montar()
    await waitFor(() => expect(container.querySelector('[data-capa-texto]')).not.toBeNull())
    const texto = container.querySelector<HTMLElement>('[data-capa-texto]')!
    expect(texto.textContent).toBe('O SEGREDO DO FAROL')
    expect(texto.style.fontFamily).toContain('Bebas Neue')
    const destaque = container.querySelector<HTMLElement>('[data-capa-destaque]')!
    expect(destaque.textContent).toBe('FAROL')
    expect(destaque.style.color).toBe(como_css('#F5B700'))
  })

  it('degrade_na_cor_principal_e_fundo_da_imagem', async () => {
    const { container } = montar()
    await waitFor(() => expect(container.querySelector('[data-capa-degrade]')).not.toBeNull())
    const degrade = container.querySelector<HTMLElement>('[data-capa-degrade]')!
    expect(degrade.style.background.toLowerCase()).toContain('linear-gradient')
    expect(degrade.style.background).toMatch(/rgba?\(17, 34, 51|#112233/i)
    expect(container.querySelector<HTMLImageElement>('[data-capa-fundo]')!.getAttribute('src')).toBe('http://x/fundo.png')
  })

  it('logo_so_quando_existe', async () => {
    const sem = montar()
    await waitFor(() => expect(sem.container.querySelector('[data-capa-texto]')).not.toBeNull())
    expect(sem.container.querySelector('[data-capa-logo]')).toBeNull()
    sem.unmount()
    const com = montar({ logo_url: 'http://x/logo.png' })
    await waitFor(() => expect(com.container.querySelector('[data-capa-logo]')).not.toBeNull())
    expect(com.container.querySelector('[data-capa-logo]')!.getAttribute('src')).toBe('http://x/logo.png')
  })
})
