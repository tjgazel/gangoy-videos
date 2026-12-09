// Erro de uma seção da tela Início, com "Tentar de novo".
import { AlertCircle, RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

const CLASSE_ERRO =
  'flex flex-col items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-6 py-10 text-center'
export function ErroSecao({ mensagem, on_tentar }: { mensagem: string; on_tentar: () => void }) {
  return (
    <div role="alert" className={CLASSE_ERRO}>
      <AlertCircle className="size-6 text-destructive" aria-hidden="true" />
      <p className="text-sm">{mensagem}</p>
      <Button variant="outline" size="sm" onClick={on_tentar}>
        <RotateCw aria-hidden="true" />
        Tentar de novo
      </Button>
    </div>
  )
}
