// Variações A, B e C geradas na aba Desenhar: escolha por rádio, áudio e semente de cada uma.
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { LETRAS, type Variacao } from './use_desenhar_voz'

export interface VariacoesVozProps {
  itens: Variacao[]
  escolhida: number
  on_escolher: (indice: number) => void
}

export function VariacoesVoz({ itens, escolhida, on_escolher }: VariacoesVozProps) {
  return (
    <RadioGroup
      value={String(escolhida)} onValueChange={(v) => on_escolher(Number(v))}
      aria-label="Variações da voz" data-testid="variacoes"
    >
      {itens.map((v, i) => {
        const letra = LETRAS[i]
        return (
          <div key={v.audio} className="flex items-center gap-2" data-testid={`variacao-${letra}`}>
            <RadioGroupItem value={String(i)} id={`variacao-${letra}`} data-testid={`escolher-variacao-${letra}`} />
            <Label htmlFor={`variacao-${letra}`}>{letra}</Label>
            <audio src={v.audio} controls data-testid={`audio-variacao-${letra}`} className="h-8" />
            <span className="text-xs text-muted-foreground">Semente {v.semente}</span>
          </div>
        )
      })}
    </RadioGroup>
  )
}
