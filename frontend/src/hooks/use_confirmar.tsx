// Confirmação imperativa: `if (await confirmar({...})) excluir()`. Renderize `dialogo` no componente.
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { DialogoConfirmar } from '@/componentes/comum/dialogo_confirmar'

export interface OpcoesConfirmar {
  titulo: string
  descricao?: string
  texto_confirmar: string
  texto_cancelar?: string
  destrutivo?: boolean
  testid_confirmar?: string
  testid_cancelar?: string
}

export function use_confirmar(): { confirmar: (opcoes: OpcoesConfirmar) => Promise<boolean>; dialogo: ReactNode } {
  const [opcoes, set_opcoes] = useState<OpcoesConfirmar | null>(null)
  const resolver = useRef<((v: boolean) => void) | null>(null)

  const confirmar = useCallback((o: OpcoesConfirmar) => {
    resolver.current?.(false) // pedido anterior pendente: cancela
    set_opcoes(o)
    return new Promise<boolean>((r) => { resolver.current = r })
  }, [])

  function responder(v: boolean) {
    resolver.current?.(v)
    resolver.current = null
    set_opcoes(null)
  }

  const dialogo = opcoes ? (
    <DialogoConfirmar aberto {...opcoes} on_confirmar={() => responder(true)} on_cancelar={() => responder(false)} />
  ) : null
  return { confirmar, dialogo }
}
