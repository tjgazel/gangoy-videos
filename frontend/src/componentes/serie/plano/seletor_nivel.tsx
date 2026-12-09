// Nível do resumo do documento (essencial, equilibrado, detalhado), sempre com um valor marcado.
import type { NivelResumo } from '@/api'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

const NIVEIS: Array<{ valor: NivelResumo; texto: string }> = [
  { valor: 'essencial', texto: 'Essencial' },
  { valor: 'equilibrado', texto: 'Equilibrado' },
  { valor: 'detalhado', texto: 'Detalhado' },
]

interface Props {
  nivel: NivelResumo
  on_mudar: (nivel: NivelResumo) => void
}

export function SeletorNivel({ nivel, on_mudar }: Props) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      value={nivel}
      aria-label="Nível do resumo"
      data-testid="nivel-fatos"
      onValueChange={(v) => { if (v && v !== nivel) on_mudar(v as NivelResumo) }}
    >
      {NIVEIS.map((op) => (
        <ToggleGroupItem key={op.valor} value={op.valor} data-valor={op.valor}>{op.texto}</ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
