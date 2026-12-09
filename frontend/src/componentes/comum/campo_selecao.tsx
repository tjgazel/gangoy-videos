// Campo de seleção com rótulo (Label + Select). `opcao_vazia` acrescenta uma opção que devolve null
// (o Radix não aceita valor vazio), o que faz o papel do `clearable` do original.
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

const NENHUM = '__nenhum__'

export interface OpcaoSelecao { valor: string; titulo: string }

export interface CampoSelecaoProps {
  id: string
  rotulo: string
  valor: string | null
  opcoes: OpcaoSelecao[]
  on_change: (valor: string | null) => void
  /** Texto da opção que limpa a escolha (valor null). Sem ele, não há opção de limpar. */
  opcao_vazia?: string
  /** Texto persistente embaixo do campo. */
  dica?: string
  disabled?: boolean
  className?: string
  /** data-testid do gatilho (o botão do select). */
  'data-testid'?: string
  /** data-testid do contêiner do campo (rótulo, select e dica). */
  testid_campo?: string
}

export function CampoSelecao(p: CampoSelecaoProps) {
  return (
    <div className={cn('grid min-w-0 flex-1 gap-1.5', p.className)} data-testid={p.testid_campo}>
      <Label htmlFor={p.id}>{p.rotulo}</Label>
      <Select
        value={p.valor ?? (p.opcao_vazia ? NENHUM : '')}
        disabled={p.disabled}
        onValueChange={(v) => p.on_change(v === NENHUM ? null : v)}
      >
        <SelectTrigger id={p.id} className="w-full" data-testid={p['data-testid']}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {p.opcao_vazia && <SelectItem value={NENHUM}>{p.opcao_vazia}</SelectItem>}
          {p.opcoes.map((o) => <SelectItem key={o.valor} value={o.valor}>{o.titulo}</SelectItem>)}
        </SelectContent>
      </Select>
      {p.dica && <p className="text-sm text-muted-foreground">{p.dica}</p>}
    </div>
  )
}
