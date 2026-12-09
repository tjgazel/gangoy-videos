// executor-jobs · D-5 · Ciclo de vida único de um job: marca 'executando' (progresso 0),
// roda o manipulador e termina 'concluido' (100), 'erro' (mensagem + sugestão) ou
// 'interrompido' quando o signal foi abortado. Nunca lança.
import type { DatabaseSync } from 'node:sqlite'
import { ErroOperacional } from '../nucleo/erros'
import type { Relogio } from '../nucleo/relogio'
import {
  atualizar_progresso,
  finalizar_execucao,
  iniciar_execucao,
  obter_job,
  type Job,
} from './fila_jobs'

export interface ApoioJob {
  job: Job
  parametros: unknown
  signal: AbortSignal
  // Progresso 0–99 (arredondado) e etapa legível; sem `etapa`, mantém a anterior.
  reportar(progresso: number, etapa?: string | null): void
}

export type ManipuladorJob = (apoio: ApoioJob) => Promise<void>

export interface ContextoCicloJob {
  banco: DatabaseSync
  relogio: Relogio
}

export interface MetaExecucao {
  job_id: string
  signal: AbortSignal
}

const SUGESTAO_INESPERADO = 'Erro inesperado. Tente novamente.'

function ler_parametros(bruto: string | null): unknown {
  if (bruto === null) return null
  try {
    return JSON.parse(bruto)
  } catch {
    return null
  }
}

// Devolve o job no estado final (ou no estado atual, se não pôde ser executado).
export async function executar_como_job(
  ctx: ContextoCicloJob,
  meta: MetaExecucao,
  fn: ManipuladorJob,
): Promise<Job | null> {
  const { banco } = ctx
  try {
    // Síncrono: o executor chama logo após `proximo_pendente`, sem await no meio.
    const job = iniciar_execucao(banco, meta.job_id)
    if (!job) return obter_job(banco, meta.job_id)

    let ultimo_progresso = 0
    let ultima_etapa: string | null = null
    let encerrado = false
    const reportar = (progresso: number, etapa?: string | null): void => {
      if (encerrado || meta.signal.aborted) return
      const valor = Number.isFinite(progresso) ? Math.min(99, Math.max(0, Math.round(progresso))) : ultimo_progresso
      const nova_etapa = etapa === undefined ? ultima_etapa : etapa
      if (valor === ultimo_progresso && nova_etapa === ultima_etapa) return
      ultimo_progresso = valor
      ultima_etapa = nova_etapa
      atualizar_progresso(banco, meta.job_id, valor, nova_etapa)
    }

    let final: Parameters<typeof finalizar_execucao>[2]
    try {
      await fn({ job, parametros: ler_parametros(job.parametros), signal: meta.signal, reportar })
      final = meta.signal.aborted ? { status: 'interrompido' } : { status: 'concluido' }
    } catch (erro: unknown) {
      if (meta.signal.aborted) final = { status: 'interrompido' }
      else if (erro instanceof ErroOperacional) final = { status: 'erro', mensagem: erro.mensagem, sugestao: erro.sugestao }
      else final = { status: 'erro', mensagem: erro instanceof Error ? erro.message : String(erro), sugestao: SUGESTAO_INESPERADO }
    }
    encerrado = true
    return finalizar_execucao(banco, meta.job_id, final, ctx.relogio.agora())
  } catch (erro: unknown) {
    // Falha do próprio banco: registra e não propaga (o worker segue para o próximo job).
    console.error(erro)
    try {
      return obter_job(banco, meta.job_id)
    } catch {
      return null
    }
  }
}
