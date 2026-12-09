// Diálogo de confirmação controlado (substitui os <v-dialog> de excluir/descartar/confirmar).
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export interface DialogoConfirmarProps {
  aberto: boolean
  titulo: string
  descricao?: string
  texto_confirmar: string
  /** Texto do botão de cancelar (padrão "Cancelar"). */
  texto_cancelar?: string
  destrutivo?: boolean
  /** `data-testid` dos botões, para manter os ids das telas originais. */
  testid_confirmar?: string
  testid_cancelar?: string
  /** `data-testid` do diálogo. */
  testid?: string
  /** Desabilita os botões e mostra um spinner no de confirmar. */
  ocupado?: boolean
  on_confirmar: () => void
  on_cancelar: () => void
}

export function DialogoConfirmar(p: DialogoConfirmarProps) {
  return (
    <Dialog open={p.aberto} onOpenChange={(aberto) => { if (!aberto) p.on_cancelar() }}>
      <DialogContent showCloseButton={false} data-testid={p.testid}>
        <DialogHeader>
          <DialogTitle>{p.titulo}</DialogTitle>
          {p.descricao && <DialogDescription>{p.descricao}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={p.ocupado} data-testid={p.testid_cancelar} onClick={p.on_cancelar}>
            {p.texto_cancelar ?? 'Cancelar'}
          </Button>
          <Button type="button" variant={p.destrutivo ? 'destructive' : 'default'} disabled={p.ocupado} data-testid={p.testid_confirmar} onClick={p.on_confirmar}>
            {p.ocupado && <LoaderCircle className="animate-spin" aria-hidden="true" />}
            {p.texto_confirmar}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
