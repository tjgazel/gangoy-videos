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
  // kits-e-motores · 3.6 (D8) · URL do ComfyUI da placa gravada no job (`job.gpu`); null quando o
  // job não está numa placa da lista efetiva (ou o executor não informou a lista).
  url_comfyui: string | null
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
  // kits-e-motores · 3.5 (D7) · Placa que pegou um job do grupo do ComfyUI: gravada em `gpu` no
  // mesmo UPDATE que marca 'executando'. Ausente: a coluna `gpu` fica como está.
  gpu?: string
  // kits-e-motores · 3.6 (D8) · Resolve a URL do ComfyUI a partir da placa gravada no job (o
  // executor usa a lista efetiva de placas; `gpu` null = máquina sem GPU detectada). Ausente:
  // `url_comfyui` do apoio fica null.
  url_placa?: (gpu: string | null) => string | null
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
    const job = iniciar_execucao(banco, meta.job_id, ctx.relogio.agora(), meta.gpu)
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
      const url_comfyui = meta.url_placa ? meta.url_placa(job.gpu) : null
      await fn({ job, parametros: ler_parametros(job.parametros), signal: meta.signal, url_comfyui, reportar })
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

// kits-e-motores · 3.6 (D8) · URL da placa do job para os manipuladores do ComfyUI. Placa fora
// da lista efetiva (a lista mudou com o job em curso) não cai em outra placa: erro pedindo para
// tentar de novo, já que o job retomado volta ao grupo e pega uma placa ativa.
export function url_comfyui_do_job(apoio: Pick<ApoioJob, 'job' | 'url_comfyui'>): string {
  if (apoio.url_comfyui) return apoio.url_comfyui
  throw new ErroOperacional(
    apoio.job.gpu !== null
      ? `A placa ${apoio.job.gpu} não está mais na lista do ComfyUI.`
      : 'O job não está em nenhuma placa do ComfyUI.',
    'Tente de novo: o job volta para a fila e pega uma placa ativa.',
  )
}
