// Erro da geração do plano (falha ao enfileirar ou job com erro): mensagem e sugestão.
import { AlertaErro } from '@/componentes/comum/alerta_erro'
import type { ErroGeracao } from './use_erro_envio'

export function AlertaGeracao({ erro }: { erro: ErroGeracao | null }) {
  if (!erro) return null
  return (
    <AlertaErro erro={erro.mensagem} testid="alerta-erro-geracao">
      {erro.sugestao && <p>{erro.sugestao}</p>}
    </AlertaErro>
  )
}
