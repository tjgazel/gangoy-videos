// Erro mostrado no topo da aba Plano: falha ao enfileirar/cancelar (o erro do job vem da fila).
import { useCallback, useState } from 'react'

export interface ErroGeracao {
  mensagem: string
  sugestao: string | null
}

export const SUGESTAO_PADRAO = 'Verifique se o Ollama está rodando e o modelo selecionado está instalado.'

export interface ErroEnvio {
  erro_envio: ErroGeracao | null
  limpar: () => void
  /** Falha de API: mensagem do erro (ou `padrao`) e a sugestão do ErroApi. */
  registrar: (e: unknown, padrao: string) => void
  /** Falha sem sugestão (ex.: cancelar). */
  registrar_simples: (e: unknown, padrao: string) => void
  definir: (erro: ErroGeracao) => void
}

export function use_erro_envio(): ErroEnvio {
  const [erro_envio, set_erro] = useState<ErroGeracao | null>(null)
  const limpar = useCallback(() => set_erro(null), [])
  const registrar = useCallback((e: unknown, padrao: string) => {
    const sugestao = (e as { sugestao?: string } | null)?.sugestao
    set_erro({ mensagem: e instanceof Error ? e.message : padrao, sugestao: sugestao ?? SUGESTAO_PADRAO })
  }, [])
  const registrar_simples = useCallback((e: unknown, padrao: string) => {
    set_erro({ mensagem: e instanceof Error ? e.message : padrao, sugestao: null })
  }, [])
  return { erro_envio, limpar, registrar, registrar_simples, definir: set_erro }
}
