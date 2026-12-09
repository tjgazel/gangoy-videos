// Alerta de erro reaproveitável (substitui <v-alert type="error">). Não renderiza nada sem erro.
import { AlertCircle } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface AlertaErroProps {
  erro: unknown | string | null
  titulo?: string
  on_tentar_de_novo?: () => void
  className?: string
  /** `data-testid` do alerta, para manter o id da tela original. */
  testid?: string
  /** Conteúdo extra abaixo da mensagem (ex.: sugestão de correção). */
  children?: ReactNode
}

// Extrai o texto de Error/ErroApi, de uma string ou de um objeto com `message`.
export function mensagem_do_erro(erro: unknown): string | null {
  if (erro == null || erro === '') return null
  if (typeof erro === 'string') return erro
  if (erro instanceof Error) return erro.message || 'Erro inesperado'
  if (typeof erro === 'object' && 'message' in erro && typeof erro.message === 'string') return erro.message
  return 'Erro inesperado'
}

export function AlertaErro({ erro, titulo, on_tentar_de_novo, className, testid, children }: AlertaErroProps) {
  const mensagem = mensagem_do_erro(erro)
  if (!mensagem) return null
  return (
    <Alert variant="destructive" className={cn(className)} data-testid={testid}>
      <AlertCircle />
      {titulo && <AlertTitle>{titulo}</AlertTitle>}
      <AlertDescription>
        <p>{mensagem}</p>
        {children}
        {on_tentar_de_novo && (
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={on_tentar_de_novo}>
            Tentar de novo
          </Button>
        )}
      </AlertDescription>
    </Alert>
  )
}
