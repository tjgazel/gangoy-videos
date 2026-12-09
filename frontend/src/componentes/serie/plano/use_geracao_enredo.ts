// Geração do enredo: job `enredo:<id>:final` da fila, enfileiramento, cancelamento e recarga ao concluir.
import { useCallback, useEffect, useRef, useState } from 'react'
import { gerar_enredo } from '@/api'
import { useFilaStore } from '@/stores/fila'
import { job_enredo, useProjetoAtualStore } from '@/stores/projeto_atual'
import { SUGESTAO_PADRAO, type ErroEnvio, type ErroGeracao } from './use_erro_envio'

export function use_geracao_enredo(projeto_id: string | null, erro: ErroEnvio) {
  const jobs = useFilaStore((s) => s.jobs)
  const cancelar_job = useFilaStore((s) => s.cancelar)
  const recarregar_projeto = useProjetoAtualStore((s) => s.recarregar)
  const [enfileirando, set_enfileirando] = useState(false)

  const job = job_enredo({ id: projeto_id }, jobs)
  const gerando = enfileirando || job?.status === 'pendente' || job?.status === 'executando'
  const erro_job: ErroGeracao | null =
    job?.status === 'erro'
      ? { mensagem: job.mensagem ?? 'Falha ao gerar o enredo.', sugestao: job.sugestao ?? SUGESTAO_PADRAO }
      : null

  // Job concluído: recarrega projeto, cenas, personagens e etapas.
  const status_anterior = useRef(job?.status)
  useEffect(() => {
    const anterior = status_anterior.current
    status_anterior.current = job?.status
    if (job?.status === 'concluido' && anterior !== 'concluido') void recarregar_projeto()
  }, [job?.status, recarregar_projeto])

  // Enfileira uma ação da API mostrando "gerando" e registrando a falha.
  const enfileirar = useCallback(
    async (acao: () => Promise<unknown>, padrao: string): Promise<void> => {
      erro.limpar()
      set_enfileirando(true)
      try {
        await acao()
      } catch (e: unknown) {
        erro.registrar(e, padrao)
      } finally {
        set_enfileirando(false)
      }
    },
    [erro],
  )

  const gerar = (instrucao_ia?: string): Promise<void> =>
    enfileirar(async () => {
      if (!projeto_id) return
      if (instrucao_ia) await gerar_enredo(projeto_id, instrucao_ia)
      else await gerar_enredo(projeto_id)
    }, 'Falha ao gerar o enredo.')

  const cancelar = (): void => {
    if (!job) return
    cancelar_job(job.id).catch((e: unknown) => erro.registrar_simples(e, 'Não foi possível cancelar a geração.'))
  }

  return { job, gerando, erro_job, gerar, cancelar, enfileirar }
}
