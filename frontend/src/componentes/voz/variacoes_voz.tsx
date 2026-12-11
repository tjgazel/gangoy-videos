// Variações A, B e C geradas na aba Desenhar: escolha por rádio, áudio e semente de cada uma.
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import type { ChecagemVoz } from '@compartilhado/contratos/checagem_voz'
import { LETRAS, type Variacao } from './use_desenhar_voz'

// Etiqueta da checagem (vozes-automaticas · 4.5): undefined = conferindo; null = falhou.
function EtiquetaChecagem({ letra, checagem }: { letra: string; checagem: ChecagemVoz | null | undefined }) {
  const motivos = checagem?.estado === 'alerta'
    ? Object.values(checagem.itens).filter((i) => i.estado === 'alerta' && i.motivo).map((i) => i.motivo)
    : []
  const [texto, cor] = checagem === undefined ? ['Conferindo…', 'text-muted-foreground']
    : checagem === null || checagem.estado === 'nao_verificada' ? ['Não verificada', 'text-muted-foreground']
    : checagem.estado === 'aprovada' ? ['Aprovada', 'text-green-700']
    : ['Alerta', 'text-amber-700']
  return (
    <span className={`text-xs ${cor}`} data-testid={`checagem-variacao-${letra}`}>
      {texto}{motivos.length > 0 && `: ${motivos.join(' ')}`}
    </span>
  )
}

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
            <EtiquetaChecagem letra={letra} checagem={v.checagem} />
          </div>
        )
      })}
    </RadioGroup>
  )
}
