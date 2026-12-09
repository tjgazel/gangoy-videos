// Estado e ações do painel de ferramentas: lista, checagem de gravação e progresso ao vivo da instalação.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Gravacao } from '@compartilhado/contratos'
import { acao_ferramenta, obter_ferramentas, type StatusFerramenta } from '@/api'
import { useFilaStore } from '@/stores/fila'

export type FaseProgresso = 'baixando' | 'extraindo' | 'pip'
export interface ProgressoFerramenta { fase: FaseProgresso; bytes?: number; total?: number }
export type AcaoFerramenta = 'verificar' | 'instalar' | 'atualizar'

export function use_ferramentas() {
  const ouvir = useFilaStore((s) => s.ouvir)
  const [itens, set_itens] = useState<StatusFerramenta[]>([])
  const [gravacao, set_gravacao] = useState<Gravacao | null>(null)
  const [erro_carregamento, set_erro] = useState('')
  // "nome:acao" em execução (evita cliques duplos); `instalando` é a ferramenta em instalação/atualização.
  const [ocupada, set_ocupada] = useState<string | null>(null)
  const [instalando, set_instalando] = useState<string | null>(null)
  const [progresso, set_progresso] = useState<ProgressoFerramenta | null>(null)
  const desinscrever = useRef<(() => void) | null>(null)

  const recarregar = useCallback(async (): Promise<void> => {
    try {
      const resposta = await obter_ferramentas()
      set_itens(resposta.ferramentas)
      set_gravacao(resposta.gravacao ?? null)
      set_erro('')
    } catch (erro) {
      set_erro(erro instanceof Error ? erro.message : 'Não foi possível carregar as ferramentas.')
    }
  }, [])

  const fechar_progresso = useCallback((): void => {
    desinscrever.current?.()
    desinscrever.current = null
    set_progresso(null)
  }, [])

  // Assina `ferramenta_progresso` só durante a instalação; só a ferramenta em instalação conta.
  const abrir_progresso = useCallback((nome: string): void => {
    if (desinscrever.current) return
    set_progresso(null)
    desinscrever.current = ouvir('ferramenta_progresso', (dados) => {
      const quadro = dados as { nome: string; fase: FaseProgresso; bytes?: number; total?: number }
      if (quadro.nome !== nome) return
      set_progresso({ fase: quadro.fase, bytes: quadro.bytes, total: quadro.total })
    })
  }, [ouvir])

  const agir = useCallback(async (nome: string, acao: AcaoFerramenta): Promise<void> => {
    set_ocupada(`${nome}:${acao}`)
    if (acao !== 'verificar') {
      set_instalando(nome)
      abrir_progresso(nome)
    }
    try {
      const { ferramenta, gravacao: nova } = await acao_ferramenta(nome as StatusFerramenta['nome'], acao)
      set_gravacao(nova)
      set_itens((atuais) =>
        atuais.some((i) => i.nome === nome)
          ? atuais.map((i) => (i.nome === nome ? ferramenta : i))
          : [...atuais, ferramenta],
      )
    } catch {
      // A falha da ferramenta chega como estado `falha`; aqui só cai com a API fora do ar.
      await recarregar()
    } finally {
      set_ocupada(null)
      if (acao !== 'verificar') {
        set_instalando(null)
        fechar_progresso()
      }
    }
  }, [abrir_progresso, fechar_progresso, recarregar])

  useEffect(() => {
    void recarregar()
    return () => fechar_progresso()
  }, [recarregar, fechar_progresso])

  return { itens, gravacao, erro_carregamento, ocupada, instalando, progresso, agir }
}
