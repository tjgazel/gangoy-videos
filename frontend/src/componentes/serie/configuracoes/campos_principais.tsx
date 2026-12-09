// Campos à vista da aba Configurações: título, ideia, duração média do episódio e cards de visual.
import { Card, CardContent } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoSelecao } from '@/componentes/comum/campo_selecao'
import { CardsVisual } from '@/componentes/serie/cards_visual'

const DURACOES = [3, 4, 5, 6, 7, 8, 9, 10]

export interface CamposPrincipaisProps {
  titulo: string
  ideia: string
  max_min: number
  visual: string | null
  aviso_duracao: boolean
  on_titulo: (v: string) => void
  on_ideia: (v: string) => void
  on_max_min: (v: number) => void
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
        <CampoSelecao
          id="config-duracao" rotulo="Duração média do episódio (minutos)" valor={String(p.max_min)}
          opcoes={DURACOES.map((d) => ({ valor: String(d), titulo: String(d) }))}
          className="flex-none" testid_campo="select-duracao" on_change={(v) => v && p.on_max_min(Number(v))}
        />
        {p.aviso_duracao && (
          <Alert variant="info" data-testid="aviso-duracao">
            <div className="col-start-1 text-sm">A duração nova vale para os episódios ainda não gerados.</div>
          </Alert>
        )}
        <CardsVisual valor={p.visual} on_escolher={p.on_visual} />
      </CardContent>
    </Card>
  )
}
