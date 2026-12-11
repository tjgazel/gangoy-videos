// Ficha do canal: médias e listas (padrão, variações, lições).
import type { FichaCanal } from '@compartilhado/contratos/referencias'
import { Card } from '@/components/ui/card'
import { NarradorFicha } from './narrador_ficha'
import { mmss, num, opcional } from './formatacao'

export function FichaCanalCartao({ ficha }: { ficha: FichaCanal }) {
  const listas = [
    { titulo: 'Padrão', itens: ficha.padrao },
    { titulo: 'Variações', itens: ficha.variacoes },
    { titulo: 'Lições', itens: ficha.licoes },
  ].filter((l) => l.itens.length)
  return (
    <Card className="gap-2 bg-accent/40 p-3" data-testid="ficha-canal">
      <h3 className="font-medium">Ficha do canal</h3>
      <div className="flex flex-wrap gap-4 text-sm">
        <span><strong>Duração média:</strong> {mmss(ficha.medias.duracao_s)}</span>
        <span><strong>Cortes/min:</strong> {num(ficha.medias.cortes_por_minuto)}</span>
        <span><strong>Palavras/min:</strong> {opcional(ficha.medias.palavras_por_minuto)}</span>
        <span><strong>LUFS:</strong> {opcional(ficha.medias.lufs)}</span>
      </div>
      <NarradorFicha narrador={ficha.narrador} />
      {listas.map((lista) => (
        <div key={lista.titulo}>
          <div className="text-sm font-medium">{lista.titulo}</div>
          <ul className="ml-5 list-disc text-sm">
            {lista.itens.map((item, i) => <li key={i}>{item}</li>)}
          </ul>
        </div>
      ))}
    </Card>
  )
}
