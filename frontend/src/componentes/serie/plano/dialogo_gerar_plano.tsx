// Diálogo de "Gerar o plano de novo": instrução opcional para a IA; o plano e as cenas atuais são substituídos.
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { CampoFormulario } from '@/componentes/comum/campo_formulario'

interface Props {
  aberto: boolean
  on_abrir_mudou: (aberto: boolean) => void
  on_confirmar: (instrucao: string | undefined) => void
}

export function DialogoGerarPlano({ aberto, on_abrir_mudou, on_confirmar }: Props) {
  const [instrucao, set_instrucao] = useState('')

  function confirmar(): void {
    const texto = instrucao.trim()
    on_abrir_mudou(false)
    set_instrucao('')
    on_confirmar(texto || undefined)
  }

  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) set_instrucao(''); on_abrir_mudou(v) }}>
      <DialogContent data-testid="dialogo-gerar-plano">
        <DialogHeader>
          <DialogTitle>Gerar o plano de novo</DialogTitle>
          <DialogDescription>O plano atual e as cenas serão substituídos.</DialogDescription>
        </DialogHeader>
        <CampoFormulario rotulo="O que a IA deve mudar?" id="campo-instrucao" ajuda={`${instrucao.length}/1000`}>
          <Textarea
            rows={3}
            maxLength={1000}
            data-testid="campo-instrucao"
            value={instrucao}
            onChange={(e) => set_instrucao(e.target.value)}
          />
        </CampoFormulario>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => on_abrir_mudou(false)}>Cancelar</Button>
          <Button type="button" data-testid="confirmar-gerar-plano" onClick={confirmar}>Gerar o plano de novo</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
