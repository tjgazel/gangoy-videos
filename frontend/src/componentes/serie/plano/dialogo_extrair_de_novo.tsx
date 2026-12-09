// Confirmação de "Extrair de novo": os fatos não usados em episódios são substituídos.
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

interface Props {
  aberto: boolean
  on_abrir_mudou: (aberto: boolean) => void
  on_confirmar: () => void
}

export function DialogoExtrairDeNovo({ aberto, on_abrir_mudou, on_confirmar }: Props) {
  return (
    <Dialog open={aberto} onOpenChange={on_abrir_mudou}>
      <DialogContent data-testid="dialogo-extrair-de-novo">
        <DialogHeader>
          <DialogTitle>Extrair de novo</DialogTitle>
          <DialogDescription>Os fatos não usados em episódios serão substituídos.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => on_abrir_mudou(false)}>Cancelar</Button>
          <Button type="button" data-testid="confirmar-extrair-de-novo" onClick={on_confirmar}>Extrair de novo</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
