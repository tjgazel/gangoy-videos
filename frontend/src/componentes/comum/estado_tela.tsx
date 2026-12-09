// Estados padrão de tela: carregando, vazio e erro (com "Tentar de novo").
import type { ReactNode } from 'react'
import { CircleAlert, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Props {
  estado: 'carregando' | 'vazio' | 'erro'
  mensagem?: string
  sugestao?: string
  texto_vazio?: string
  /** Slot `acao_vazio` do original. */
  acao_vazio?: ReactNode
  on_tentar?: () => void
}

export function EstadoTela({ estado, mensagem, sugestao, texto_vazio, acao_vazio, on_tentar }: Props) {
  return (
    <div className="py-8 text-center" data-testid="estado-tela">
      {estado === 'carregando' && (
        <Loader2 className="mx-auto size-6 animate-spin text-primary" role="status" aria-label="Carregando" />
      )}

      {estado === 'vazio' && (
        <div>
          <p className="mb-4 text-base text-muted-foreground">{texto_vazio}</p>
          {acao_vazio}
        </div>
      )}

      {estado === 'erro' && (
        <div>
          <CircleAlert className="mx-auto mb-2 size-8 text-destructive" aria-hidden="true" />
          <p className="text-base">{mensagem}</p>
          {sugestao && <p className="mt-1 text-sm text-muted-foreground">{sugestao}</p>}
          <Button variant="secondary" className="mt-4" onClick={on_tentar}>
            Tentar de novo
          </Button>
        </div>
      )}
    </div>
  )
}
