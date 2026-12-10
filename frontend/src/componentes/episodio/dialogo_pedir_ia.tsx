// episodio-editavel 4.4 · "Pedir à IA" numa cena: escolhe fala ou imagem, descreve a mudança, acompanha
// o job na fila e mostra "Antes" e "Depois"; a ficha do personagem só é corrigida se o usuário marcar.
// Uso (cabeçalho do episódio / card de cena): `ordem` nulo mantém o diálogo fechado; `on_aplicado` dispara
// depois de a sugestão ser aplicada (a tela recarrega a cena) e logo antes de `on_fechar`.
import { Loader2 } from 'lucide-react'
import type { AlvoReescrita, Cena } from '@/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { ProgressoIndeterminado } from '@/componentes/comum/progresso_indeterminado'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { use_pedir_ia } from './cena/use_pedir_ia'
import { SugestaoPedirIa } from './sugestao_pedir_ia'
import { SugestaoErro } from '@/componentes/comum/sugestao_erro'

export interface DialogoPedirIaProps {
  projeto_id: string
  /** Ordem da cena; `null` mantém o diálogo fechado. */
  ordem: number | null
  cena: Cena | null
  on_fechar: () => void
  on_aplicado: () => void
}

export function DialogoPedirIa({ projeto_id, ordem, cena, on_fechar, on_aplicado }: DialogoPedirIaProps) {
  const ia = use_pedir_ia({ projeto_id, ordem, on_fechar, on_aplicado })
  const { alvo, instrucao, sugestao, corrigir_ficha, ocupado, erro, aguardando } = ia
  const setAlvo = ia.set_alvo, setInstrucao = ia.set_instrucao, setCorrigirFicha = ia.set_corrigir_ficha
  const { pedir, usar, descartar } = ia

  const eh_imagem = sugestao?.alvo === 'imagem'
  const antes = !sugestao ? '' : (sugestao.antes ?? (sugestao.alvo === 'fala' ? cena?.texto_fala : cena?.prompt_visual) ?? '')
  const depois = (sugestao?.alvo === 'fala' ? sugestao.texto_fala : sugestao?.prompt_visual) ?? ''

  return (
    <Dialog open={ordem !== null} onOpenChange={(aberto) => { if (!aberto) on_fechar() }}>
      <DialogContent className="sm:max-w-xl" data-testid="dialogo-pedir-ia">
        <DialogHeader>
          <DialogTitle>Pedir à IA · cena {ordem}</DialogTitle>
          <DialogDescription className="sr-only">Peça à IA para reescrever a fala ou o visual desta cena.</DialogDescription>
        </DialogHeader>

        <ToggleGroup
          type="single"
          variant="outline"
          value={alvo}
          disabled={aguardando || ocupado}
          onValueChange={(v) => { if (v) setAlvo(v as AlvoReescrita) }}
          aria-label="O que a IA deve reescrever"
        >
          <ToggleGroupItem value="fala" data-testid="alvo-fala">Fala</ToggleGroupItem>
          <ToggleGroupItem value="imagem" data-testid="alvo-imagem">Imagem</ToggleGroupItem>
        </ToggleGroup>

        {erro && (
          <Alert variant="destructive" data-testid="alerta-erro-pedir-ia">
            <AlertDescription className="text-destructive">
              <p className="font-medium">{erro.mensagem}</p>
              {erro.sugestao && <p><SugestaoErro sugestao={erro.sugestao} /></p>}
            </AlertDescription>
          </Alert>
        )}

        {aguardando ? (
          <div data-testid="progresso-pedir-ia">
            <p className="mb-2 text-sm">A IA está reescrevendo…</p>
            <ProgressoIndeterminado />
          </div>
        ) : sugestao ? (
          <SugestaoPedirIa
            sugestao={sugestao}
            antes={antes}
            depois={depois}
            antes_pt={eh_imagem ? (cena?.prompt_visual_pt ?? '') : ''}
            depois_pt={eh_imagem ? (sugestao.prompt_visual_pt ?? '') : ''}
            corrigir_ficha={corrigir_ficha}
            on_corrigir_ficha={setCorrigirFicha}
          />
        ) : (
          <div className="grid gap-2">
            <Label htmlFor="instrucao-pedir-ia">O que mudar?</Label>
            <Textarea
              id="instrucao-pedir-ia"
              data-testid="campo-instrucao"
              value={instrucao}
              maxLength={1000}
              rows={3}
              onChange={(e) => setInstrucao(e.target.value)}
            />
            <span className="text-right text-xs text-muted-foreground">{instrucao.length}/1000</span>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" data-testid="btn-fechar-pedir-ia" onClick={on_fechar}>Fechar</Button>
          {sugestao && !aguardando ? (
            <>
              <Button type="button" variant="ghost" disabled={ocupado} data-testid="btn-descartar" onClick={() => void descartar()}>
                Descartar
              </Button>
              <Button type="button" disabled={ocupado} data-testid="btn-usar" onClick={() => void usar()}>
                {ocupado && <Loader2 className="animate-spin" />}Usar
              </Button>
            </>
          ) : !aguardando ? (
            <Button type="button" disabled={!instrucao.trim() || ocupado} data-testid="btn-pedir" onClick={() => void pedir()}>
              {ocupado && <Loader2 className="animate-spin" />}Pedir
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
