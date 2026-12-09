// executor-jobs · 3.4 · Espera os jobs de uma resposta 202 chegarem a um estado final.
// Usa `executor.aguardar` (sem polling nem tempo real).
import type { Job } from '../../backend/fila/fila_jobs'
import type { InstanciaServidor } from '../../backend/nucleo/servidor'
import { listar_cenas, type Cena } from '../../backend/roteiro/enredo'
import { obter_projeto } from '../../backend/projetos/projetos'

export async function aguardar_jobs(inst: InstanciaServidor, jobs: ReadonlyArray<{ id: string }>): Promise<Job[]> {
  return Promise.all(jobs.map((j) => inst.executor.aguardar(j.id)))
}

// Lê uma resposta 202 `{ jobs: [{ id, referencia }] }`.
export interface RespostaJobs {
  jobs: Array<{ id: string; referencia: string }>
}

// projetos-e-cast · D-7 · `POST gerar-enredo` responde 202 com o job `enredo:<id>:final`. Enfileira,
// espera o job e devolve o job final com o enredo e as cenas gravados (o antigo corpo do 200).
export async function gerar_enredo_e_aguardar(
  inst: InstanciaServidor,
  projeto_id: string,
): Promise<{ job: Job; enredo: string; cenas: Cena[] }> {
  const res = await fetch(`http://127.0.0.1:${inst.porta}/api/projetos/${projeto_id}/gerar-enredo`, { method: 'POST' })
  if (res.status !== 202) throw new Error(`gerar-enredo devolveu ${res.status} (esperado 202)`)
  const { jobs } = (await res.json()) as RespostaJobs
  if (jobs[0]?.referencia !== `enredo:${projeto_id}:final`) throw new Error(`referência inesperada: ${jobs[0]?.referencia}`)
  const job = await inst.executor.aguardar(jobs[0].id)
  return { job, enredo: obter_projeto(inst.banco, projeto_id)?.enredo ?? '', cenas: listar_cenas(inst.banco, projeto_id) }
}
