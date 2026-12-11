// pacote-publicacao · 4.1 · D7 · Capa do episódio: fundo gerado + degradê na cor principal + texto curto
// em maiúsculas na fonte dos títulos (última palavra na cor de destaque) + logo no canto, em 1280×720.
import { useEffect, useState } from 'react'
import { AbsoluteFill, cancelRender, continueRender, delayRender, Img } from 'remotion'
import type { MarcaCanal } from '../contratos/canal'
import { aguardar_fonte, familia_fonte } from './fontes'

export const CAPA_LARGURA = 1280
export const CAPA_ALTURA = 720

export type PropsCapa = {
  texto: string
  marca: MarcaCanal
  /** URL da imagem de fundo (nula: fundo liso na cor principal). */
  fundo_url: string | null
  /** URL do logo (nula: sem logo). */
  logo_url: string | null
}

export const PROPS_CAPA_PADRAO: PropsCapa = {
  texto: 'Texto da capa',
  marca: { cor_principal: '#7C5CFF', cor_destaque: '#F5B700', fonte_titulos: 'Inter', logo: null },
  fundo_url: null,
  logo_url: null,
}

// `#RRGGBB` → rgba com opacidade (cor fora desse formato passa direto, sem transparência).
function com_opacidade(cor: string, opacidade: number): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(cor.trim())
  if (!m) return cor
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${opacidade})`
}

export const Capa = ({ texto, marca, fundo_url, logo_url }: PropsCapa) => {
  const [handle] = useState(() => delayRender('Carregando a fonte da capa'))
  useEffect(() => {
    aguardar_fonte(marca.fonte_titulos).then(() => continueRender(handle), (e) => cancelRender(e))
  }, [handle, marca.fonte_titulos])

  const palavras = texto.trim().toUpperCase().split(/\s+/).filter(Boolean)
  const ultima = palavras.pop() ?? ''
  return (
    <AbsoluteFill style={{ backgroundColor: marca.cor_principal }}>
      {fundo_url ? (
        <Img data-capa-fundo="" src={fundo_url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : null}
      <AbsoluteFill
        data-capa-degrade=""
        style={{ background: `linear-gradient(90deg, ${com_opacidade(marca.cor_principal, 0.95)} 0%, ${com_opacidade(marca.cor_principal, 0.75)} 45%, ${com_opacidade(marca.cor_principal, 0)} 85%)` }}
      />
      <AbsoluteFill style={{ justifyContent: 'center', padding: '0 64px' }}>
        <div
          data-capa-texto=""
          style={{
            width: '62%',
            fontFamily: familia_fonte(marca.fonte_titulos),
            fontSize: 150,
            lineHeight: 1.02,
            color: '#FFFFFF',
            textShadow: '0 4px 18px rgba(0, 0, 0, 0.55)',
          }}
        >
          {palavras.length > 0 ? `${palavras.join(' ')} ` : ''}
          <span data-capa-destaque="" style={{ color: marca.cor_destaque }}>{ultima}</span>
        </div>
      </AbsoluteFill>
      {logo_url ? (
        <Img data-capa-logo="" src={logo_url} style={{ position: 'absolute', top: 36, right: 40, height: 96, maxWidth: 240, objectFit: 'contain' }} />
      ) : null}
    </AbsoluteFill>
  )
}
