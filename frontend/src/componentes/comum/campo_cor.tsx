// Campo de cor: seletor nativo + campo hex digitável.
import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const HEX = /^#[0-9a-f]{6}$/i

export interface CampoCorProps {
  id: string
  rotulo: string
  cor: string
  on_mudar: (cor: string) => void
}

// O hex só aplica a cor quando forma um #RRGGBB válido.
export function CampoCor({ id, rotulo, cor, on_mudar }: CampoCorProps) {
  const [texto, setTexto] = useState(cor)
  const [anterior, setAnterior] = useState(cor)
  if (anterior !== cor) {
    // A cor mudou por fora (seletor ou salvamento): o texto acompanha.
    setAnterior(cor)
    setTexto(cor)
  }
  function definir(valor: string) {
    const v = valor.trim()
    setTexto(v)
    if (HEX.test(v)) on_mudar(v.toUpperCase())
  }
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{rotulo}</Label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="color"
          value={cor.toLowerCase()}
          className="h-9 w-12 shrink-0 cursor-pointer rounded-md border bg-transparent p-1"
          onChange={(e) => definir(e.target.value)}
        />
        <Input
          aria-label={`${rotulo} em hex`}
          value={texto}
          maxLength={7}
          className="font-mono uppercase"
          onChange={(e) => definir(e.target.value)}
          onBlur={() => setTexto(cor)}
        />
      </div>
    </div>
  )
}
