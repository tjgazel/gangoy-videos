// Campos à vista da aba Configurações: título, ideia e cards de visual (a duração fica na seção Formato).
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CardsVisual } from '@/componentes/serie/cards_visual'

export interface CamposPrincipaisProps {
  titulo: string
  ideia: string
  visual: string | null
  on_titulo: (v: string) => void
  on_ideia: (v: string) => void
  on_visual: (v: string) => void
}

export function CamposPrincipais(p: CamposPrincipaisProps) {
  return (
    <Card className="mb-4">
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="config-titulo">Título</Label>
          <Input id="config-titulo" value={p.titulo} data-testid="campo-titulo" onChange={(e) => p.on_titulo(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="config-ideia">Ideia da história</Label>
          <Textarea id="config-ideia" rows={4} value={p.ideia} data-testid="campo-ideia" onChange={(e) => p.on_ideia(e.target.value)} />
        </div>
        <CardsVisual valor={p.visual} on_escolher={p.on_visual} />
      </CardContent>
    </Card>
  )
}
