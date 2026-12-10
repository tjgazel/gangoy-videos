// narracao-primeiro · 5.2 · Legenda queimada: um bloco por vez, a palavra falada na cor de destaque.
import { useEffect, useState } from 'react'
import { AbsoluteFill, cancelRender, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion'
import type { EstiloLegenda, ItemLegenda } from '../compartilhado/contratos/linha_do_tempo'
import { legenda_no_quadro, palavra_ativa_no_quadro } from './calculos'
import { aguardar_fonte, familia_fonte } from './fontes'

const ALINHAMENTO: Record<EstiloLegenda['posicao'], 'flex-end' | 'center' | 'flex-start'> = {
  baixo: 'flex-end',
  centro: 'center',
  topo: 'flex-start',
}

export const LegendaPalavras = ({ blocos, estilo }: { blocos: readonly ItemLegenda[]; estilo: EstiloLegenda }) => {
  const quadro = useCurrentFrame()
  const { fps, height } = useVideoConfig()
  const [handle] = useState(() => delayRender('Carregando a fonte da legenda'))
  useEffect(() => {
    aguardar_fonte(estilo.fonte).then(() => continueRender(handle), (e) => cancelRender(e))
  }, [handle, estilo.fonte])

  const bloco = legenda_no_quadro(blocos, quadro, fps)
  if (!bloco) return <AbsoluteFill data-legenda-vazia="" />
  const ativa = palavra_ativa_no_quadro(bloco.palavras, quadro, fps)
  return (
    <AbsoluteFill
      style={{ justifyContent: ALINHAMENTO[estilo.posicao], alignItems: 'center', padding: height * 0.08 }}
    >
      <div
        data-legenda=""
        style={{
          fontFamily: familia_fonte(estilo.fonte),
          fontSize: height * 0.045,
          lineHeight: 1.15,
          textAlign: 'center',
          textTransform: 'uppercase',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: '0 0.3em',
          textShadow: '0 0 0.12em #000, 0 0.05em 0.1em #000',
        }}
      >
        {bloco.palavras.map((p, i) => (
          <span key={`${i}-${p.inicio_s}`} data-palavra="" style={{ color: i === ativa ? estilo.cor_destaque : estilo.cor_texto }}>
            {p.texto}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  )
}
