// Seção Formato da aba Configurações: o editor sobre a cópia do formato da série, o nome do formato de origem
// e "Recarregar de um formato" (diálogo que lista os formatos e pede confirmação antes de substituir a cópia).
import { useEffect, useState } from 'react'
import type { DadosFormato, Formato, OrigemCampos } from '@compartilhado/contratos/formato'
import { listar_formatos } from '@/api'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EditorFormato } from '@/componentes/formatos/editor_formato'

export interface SecaoFormatoProps {
  dados: DadosFormato
  origem_campos: OrigemCampos
  formato_origem_id: string | null
  aviso_duracao: boolean
  desabilitado: boolean
  ao_mudar: (dados: DadosFormato, origem_campos: OrigemCampos) => void
  on_recarregar: (formato_id: string) => void
}

export function SecaoFormato(p: SecaoFormatoProps) {
  const [formatos, set_formatos] = useState<Formato[]>([])
  const [aberto, set_aberto] = useState(false)
  const [escolhido, set_escolhido] = useState<string | null>(null)

  useEffect(() => {
    let ativo = true
    void listar_formatos().then(
      (fs) => { if (ativo) set_formatos(fs) },
      () => { /* sem a lista, o nome da origem e o diálogo ficam vazios */ },
    )
    return () => { ativo = false }
  }, [])

  const nome_origem = p.formato_origem_id === null
    ? 'origem apagada'
    : (formatos.find((f) => f.id === p.formato_origem_id)?.nome ?? p.formato_origem_id)

  function fechar() { set_aberto(false); set_escolhido(null) }

  return (
    <Card className="mb-4" data-testid="secao-formato-serie">
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Formato</h2>
            <p className="text-sm text-muted-foreground">Formato de origem: <span data-testid="formato-origem-nome">{nome_origem}</span></p>
          </div>
          <Button type="button" variant="outline" disabled={p.desabilitado} data-testid="btn-recarregar-formato" onClick={() => set_aberto(true)}>
            Recarregar de um formato
          </Button>
        </div>
        {p.aviso_duracao && (
          <Alert variant="info" data-testid="aviso-duracao">
            <div className="col-start-1 text-sm">A duração nova vale para os episódios ainda não gerados.</div>
          </Alert>
        )}
        <EditorFormato dados={p.dados} origem_campos={p.origem_campos} ao_mudar={p.ao_mudar} somente_leitura={p.desabilitado} />
      </CardContent>

      <Dialog open={aberto} onOpenChange={(a) => { if (!a) fechar() }}>
        <DialogContent showCloseButton={false} data-testid="dialogo-recarregar-formato">
          <DialogHeader>
            <DialogTitle>Recarregar de um formato</DialogTitle>
            <DialogDescription>Escolha o formato. A cópia atual do formato será substituída (as edições feitas nela se perdem).</DialogDescription>
          </DialogHeader>
          <div role="radiogroup" aria-label="Formatos" className="flex max-h-72 flex-col gap-2 overflow-y-auto">
            {formatos.map((f) => (
              <button
                key={f.id} type="button" role="radio" aria-checked={escolhido === f.id} data-testid={`opcao-formato-${f.id}`}
                className={`rounded-md border p-3 text-left text-sm ${escolhido === f.id ? 'border-primary bg-accent' : ''}`}
                onClick={() => set_escolhido(f.id)}
              >
                <span className="font-medium">{f.nome}</span>
                <span className="block text-xs text-muted-foreground">{f.descricao}</span>
              </button>
            ))}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" data-testid="cancelar-recarregar" onClick={fechar}>Cancelar</Button>
            <Button
              type="button" disabled={!escolhido} data-testid="confirmar-recarregar"
              onClick={() => { if (escolhido) { p.on_recarregar(escolhido); fechar() } }}
            >
              Substituir a cópia
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
