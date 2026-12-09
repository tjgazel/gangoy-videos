// Diálogo de "Replanejar os próximos episódios": instrução opcional; `on_confirmar` recebe o texto
// aparado (ou undefined). Não chama a API.
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'
import { Textarea } from '@/components/ui/textarea'

interface Props {
  aberto: boolean
  on_abrir_mudou: (aberto: boolean) => void
  on_confirmar: (instrucao: string | undefined) => void
}

export function DialogoReplanejar({ aberto, on_abrir_mudou, on_confirmar }: Props) {
  const [instrucao, set_instrucao] = useState('')

  function confirmar(): void {
    const texto = instrucao.trim()
    on_abrir_mudou(false)
    set_instrucao('')
    on_confirmar(texto || undefined)
  }

  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) set_instrucao(''); on_abrir_mudou(v) }}>
      <DialogContent data-testid="dialogo-replanejar">
        <DialogHeader>
          <DialogTitle>Replanejar os próximos episódios</DialogTitle>
          <DialogDescription>Os episódios ainda não gerados serão substituídos pelo plano novo.</DialogDescription>
        </DialogHeader>
        <CampoFormulario rotulo="Para onde a história deve ir?" id="campo-replanejar" ajuda={`${instrucao.length}/1000`}>
          <Textarea
            rows={3}
            maxLength={1000}
            data-testid="campo-replanejar"
            value={instrucao}
            onChange={(e) => set_instrucao(e.target.value)}
          />
        </CampoFormulario>
        <DialogFooter>
          <Button type="button" variant="outline" data-testid="cancelar-replanejar" onClick={() => on_abrir_mudou(false)}>Cancelar</Button>
          <Button type="button" data-testid="confirmar-replanejar" onClick={confirmar}>Replanejar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
