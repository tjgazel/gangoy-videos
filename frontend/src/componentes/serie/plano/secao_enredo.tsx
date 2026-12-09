// Fluxo do enredo (sem modo resumo): estado da geração e botão de gerar o plano.
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Props {
  gerando: boolean
  com_enredo: boolean
  com_erro: boolean
  on_gerar: () => void
}

export function SecaoEnredo({ gerando, com_enredo, com_erro, on_gerar }: Props) {
  const texto = gerando
    ? 'Gerando o roteiro…'
    : com_enredo
      ? 'Gerado. Gerar o plano de novo substitui o plano e as cenas atuais.'
      : 'Ainda não gerado.'
  const rotulo = com_erro ? 'Gerar de novo' : com_enredo ? 'Gerar o plano de novo' : 'Gerar roteiro'
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground" data-testid="texto-estado-enredo">{texto}</p>
      <Button type="button" disabled={gerando} data-testid="btn-gerar-enredo" onClick={on_gerar}>
        <RefreshCw /> {rotulo}
      </Button>
    </div>
  )
}
