// Seleção de jobs do histórico e ações (individuais e em lote) sobre a fila.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { JobResposta } from '@/api'
import { useFilaStore } from '@/stores/fila'
import { FINALIZADOS, RETOMAVEIS } from './formatar_job'

interface Entrada {
  jobs: JobResposta[]
  carregar: () => Promise<void>
  set_erro: (mensagem: string) => void
}

export function use_selecao_jobs({ jobs, carregar, set_erro }: Entrada) {
  const [selecionados, set_selecionados] = useState<string[]>([])
  const [em_lote, set_em_lote] = useState(false)

  // Só permanecem selecionados os jobs ainda presentes na página.
  useEffect(() => {
    set_selecionados((atual) => {
      const resto = atual.filter((id) => jobs.some((j) => j.id === id))
      return resto.length === atual.length ? atual : resto
    })
  }, [jobs])

  const sel_jobs = useMemo(() => jobs.filter((j) => selecionados.includes(j.id)), [jobs, selecionados])
  const aplicaveis_tentar = useMemo(() => sel_jobs.filter((j) => RETOMAVEIS.includes(j.status)), [sel_jobs])
  const aplicaveis_descartar = useMemo(() => sel_jobs.filter((j) => FINALIZADOS.includes(j.status)), [sel_jobs])
  const todos_marcados = jobs.length > 0 && selecionados.length === jobs.length

  const alternar = useCallback((id: string, marcado: boolean) => {
    set_selecionados((atual) => {
      const sem = atual.filter((x) => x !== id)
      return marcado ? [...sem, id] : sem
    })
  }, [])
  const marcar_todos = useCallback(
    (marcado: boolean) => set_selecionados(marcado ? jobs.map((j) => j.id) : []),
    [jobs],
  )
  const limpar_selecao = useCallback(() => set_selecionados([]), [])

  const em_lote_acao = useCallback(
    async (tipo: 'tentar' | 'descartar') => {
      const fila = useFilaStore.getState()
      const alvo =
        tipo === 'tentar'
          ? [...aplicaveis_tentar].sort((a, b) => (a.criado_em ?? 0) - (b.criado_em ?? 0))
          : aplicaveis_descartar
      set_em_lote(true)
      let falhas = 0
      for (const j of alvo) {
        try {
          await (tipo === 'tentar' ? fila.retomar(j.id) : fila.descartar(j.id))
        } catch {
          falhas++
        }
      }
      set_em_lote(false)
      set_selecionados([])
      await carregar()
      // carregar() limpa o erro em caso de sucesso: reafirma o resumo do lote.
      set_erro(falhas > 0 ? `${falhas} de ${alvo.length} ações falharam.` : '')
    },
    [aplicaveis_tentar, aplicaveis_descartar, carregar, set_erro],
  )

  // Ação individual: informa a falha e recarrega a página.
  const agir = useCallback(
    async (acao: () => Promise<unknown>) => {
      try {
        await acao()
        set_erro('')
      } catch (e) {
        set_erro(e instanceof Error ? e.message : 'Não foi possível concluir a ação.')
      }
      void carregar()
    },
    [carregar, set_erro],
  )

  return {
    selecionados,
    em_lote,
    aplicaveis_tentar: aplicaveis_tentar.length,
    aplicaveis_descartar: aplicaveis_descartar.length,
    todos_marcados,
    alternar,
    marcar_todos,
    limpar_selecao,
    em_lote_acao,
    agir,
  }
}
