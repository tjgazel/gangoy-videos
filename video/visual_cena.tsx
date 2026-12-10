// narracao-primeiro · 5.3 · Visual de uma cena: imagem com Ken Burns, vídeo (com último quadro congelado) ou espera.
import { AbsoluteFill, OffthreadVideo, useVideoConfig } from 'remotion'
import type { ItemCena } from '../compartilhado/contratos/linha_do_tempo'
import { familia_fonte } from './fontes'
import { KenBurns } from './ken_burns'

export const VisualCena = ({
  cena,
  urls,
  duracao_quadros,
}: {
  cena: ItemCena
  urls: Record<string, string>
  duracao_quadros: number
}) => {
  const { height } = useVideoConfig()
  const v = cena.visual
  if (v.tipo === 'espera') {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: '#18181b',
          color: '#a1a1aa',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: familia_fonte('Inter'),
          fontSize: height * 0.04,
        }}
      >
        Cena {v.numero} ainda não gerada
      </AbsoluteFill>
    )
  }
  const src = urls[v.arquivo] ?? ''
  if (v.tipo === 'imagem') return <KenBurns src={src} movimento={v.movimento} duracao_quadros={duracao_quadros} />
  // Vídeo: toca mudo (a voz vem da trilha de narração). Se o vídeo é mais curto que a cena (`congelar_final`),
  // o último quadro fica na tela até o fim da cena: o `OffthreadVideo` do Remotion mantém o último quadro
  // quando o arquivo acaba (sem `loop`), no preview e no render. Sem `congelar_final`, a cena corta o vídeo.
  return (
    <AbsoluteFill data-visual="video" data-congelar-final={String(v.congelar_final)} style={{ backgroundColor: '#000' }}>
      <OffthreadVideo src={src} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    </AbsoluteFill>
  )
}
