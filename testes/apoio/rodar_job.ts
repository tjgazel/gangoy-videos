// executor-jobs · 3.9 · Roda um manipulador pelo ciclo único (`executar_como_job`) sem passar
// pelo executor: cria o job pendente com os parâmetros e devolve o job no estado final.
import type { DatabaseSync } from 'node:sqlite'
import { executar_como_job, type ManipuladorJob } from '../../backend/fila/ciclo_job'
import { criar_job, type Job, type PrioridadeJob } from '../../backend/fila/fila_jobs'
import { relogio_real, type Relogio } from '../../backend/nucleo/relogio'

export interface OpcoesRodarJob {
  prioridade?: PrioridadeJob
  projeto_id?: string | null
  referencia?: string | null
  relogio?: Relogio
  signal?: AbortSignal
}

export async function rodar_job(
  banco: DatabaseSync,
  nome: string,
  manipulador: ManipuladorJob,
  parametros: unknown,
  opcoes: OpcoesRodarJob = {},
): Promise<Job> {
  const job = criar_job(banco, {
    nome,
    prioridade: opcoes.prioridade ?? 'batch',
    projeto_id: opcoes.projeto_id,
    referencia: opcoes.referencia,
    parametros,
  })
  const final = await executar_como_job(
    { banco, relogio: opcoes.relogio ?? relogio_real },
    { job_id: job.id, signal: opcoes.signal ?? new AbortController().signal },
    manipulador,
  )
  if (!final) throw new Error('executar_como_job não devolveu o job.')
  return final
}

// kits-e-motores · 3.6 (D8) · Roda o manipulador falando com `url` (no lugar da URL da placa que o
// executor resolve) e, com `gpu`, como se o job tivesse sido gravado nessa placa.
export function na_url(url: string, manipulador: ManipuladorJob, gpu?: string): ManipuladorJob {
  return (apoio) => manipulador({ ...apoio, url_comfyui: url, job: gpu === undefined ? apoio.job : { ...apoio.job, gpu } })
}
