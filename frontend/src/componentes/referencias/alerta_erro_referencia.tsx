// Erro da tela Referências: mensagem, sugestão da API e botão para dispensar.
import { X } from 'lucide-react'
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import { SugestaoErro } from '@/componentes/comum/sugestao_erro'
import { Button } from '@/components/ui/button'

export interface ErroReferencia {
  mensagem: string
  sugestao?: string
}

interface Props {
  erro: ErroReferencia | null
  on_fechar: () => void
}

export function AlertaErroReferencia({ erro, on_fechar }: Props) {
  if (!erro) return null
  return (
    <div className="relative mb-3" data-testid="erro-referencias">
      <AlertaErro erro={erro.mensagem} />
      {erro.sugestao && <p className="mt-1 text-sm text-muted-foreground"><SugestaoErro sugestao={erro.sugestao} /></p>}
      <Button type="button" variant="ghost" size="icon-xs" className="absolute right-2 top-2" aria-label="Fechar alerta" onClick={on_fechar}>
        <X />
      </Button>
    </div>
  )
}
