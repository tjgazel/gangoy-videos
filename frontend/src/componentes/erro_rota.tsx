// errorElement das rotas filhas: o shell (barra lateral, topo) continua visível e só a área da tela mostra o erro.
import { CircleAlert } from 'lucide-react'
import { useNavigate, useRouteError } from 'react-router'
import { Button } from '@/components/ui/button'

export function ErroRota() {
  const erro = useRouteError()
  const navegar = useNavigate()
  const detalhe = erro instanceof Error ? erro.message : typeof erro === 'string' ? erro : ''

  return (
    <div className="py-8 text-center" data-testid="erro-rota">
      <CircleAlert className="mx-auto mb-2 size-8 text-destructive" aria-hidden="true" />
      <p className="text-base">Algo deu errado ao mostrar esta tela.</p>
      {detalhe && <p className="mt-1 text-sm text-muted-foreground">{detalhe}</p>}
      <Button variant="secondary" className="mt-4" onClick={() => navegar('/inicio')}>
        Ir para o Início
      </Button>
    </div>
  )
}
