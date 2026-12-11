// formatos · 5.2 · Peças do editor de formato: campo com rótulo e selo de origem, texto, número e escolha.
import { useId, useState, type ReactNode } from 'react'
import type { OrigemCampo, OrigemCampos } from '@compartilhado/contratos/formato'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

const ROTULO_ORIGEM: Record<OrigemCampo, string> = { pronto: 'pronto', medido: 'medido', ia: 'IA', voce: 'você' }
const DICA_ORIGEM: Record<OrigemCampo, string> = {
  pronto: 'Veio de um formato pronto',
  medido: 'Medido nas referências, sem IA',
  ia: 'Sugerido pela IA a partir das referências',
  voce: 'Editado por você',
}

export function SeloOrigem({ caminho, origem }: { caminho: string; origem: OrigemCampos }) {
  const valor = origem[caminho]
  if (!valor) return null
  return (
    <Badge variant={valor === 'voce' ? 'default' : 'secondary'} title={DICA_ORIGEM[valor]} data-testid={`origem-${caminho}`}>
      {ROTULO_ORIGEM[valor]}
    </Badge>
  )
}

interface CampoProps {
  rotulo: string
  caminho: string
  origem: OrigemCampos
  ajuda?: string
  className?: string
  children: (id: string) => ReactNode
}

/** Rótulo + selo de origem em cima do controle (recebe o `id` para ligar rótulo e controle). */
export function Campo({ rotulo, caminho, origem, ajuda, className, children }: CampoProps) {
  const id = useId()
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-sm font-medium">{rotulo}</label>
        <SeloOrigem caminho={caminho} origem={origem} />
      </div>
      {children(id)}
      {ajuda ? <p className="text-xs text-muted-foreground">{ajuda}</p> : null}
    </div>
  )
}

export function CampoTexto({ id, valor, desabilitado, ao_mudar }: { id: string; valor: string; desabilitado: boolean; ao_mudar: (v: string) => void }) {
  return <Input id={id} value={valor} disabled={desabilitado} onChange={(e) => ao_mudar(e.target.value)} />
}

/** Número com texto local: deixa apagar e digitar; só avisa quando o texto vira um número. */
export function CampoNumero({ id, valor, min, max, passo = 1, desabilitado, ao_mudar }: {
  id: string; valor: number; min: number; max: number; passo?: number; desabilitado: boolean; ao_mudar: (v: number) => void
}) {
  const [texto, set_texto] = useState<string | null>(null)
  return (
    <Input
      id={id}
      type="number"
      min={min}
      max={max}
      step={passo}
      disabled={desabilitado}
      value={texto ?? String(valor)}
      onChange={(e) => {
        set_texto(e.target.value)
        const n = Number(e.target.value)
        if (e.target.value.trim() !== '' && Number.isFinite(n)) ao_mudar(n)
      }}
      onBlur={() => set_texto(null)}
    />
  )
}

export function CampoEscolha<T extends string>({ id, valor, opcoes, desabilitado, ao_mudar }: {
  id: string; valor: T; opcoes: readonly (readonly [T, string])[]; desabilitado: boolean; ao_mudar: (v: T) => void
}) {
  return (
    <select
      id={id}
      value={valor}
      disabled={desabilitado}
      onChange={(e) => ao_mudar(e.target.value as T)}
      className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
    >
      {opcoes.map(([v, r]) => <option key={v} value={v} className="bg-background">{r}</option>)}
    </select>
  )
}
