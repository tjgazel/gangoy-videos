// narracao-primeiro · 5.3 · Imagem com Ken Burns: escala em torno do centro e deslocamento em fração do quadro.
import { AbsoluteFill, Img, useCurrentFrame } from 'remotion'
import type { MovimentoKenBurnsLinha } from '../compartilhado/contratos/linha_do_tempo'
import { transformacao_ken_burns } from './calculos'

// Dentro de uma `Sequence` da cena: o quadro local vai de 0 a `duracao_quadros`.
export const KenBurns = ({
  src,
  movimento,
  duracao_quadros,
}: {
  src: string
  movimento: MovimentoKenBurnsLinha
  duracao_quadros: number
}) => {
  const quadro = useCurrentFrame()
  const progresso = duracao_quadros > 0 ? quadro / duracao_quadros : 0
  const { escala, x, y } = transformacao_ken_burns(movimento, progresso)
  return (
    <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: '#000' }}>
      <Img
        src={src}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: `translate(${x * 100}%, ${y * 100}%) scale(${escala})`,
          transformOrigin: '50% 50%',
        }}
      />
    </AbsoluteFill>
  )
}
