// Jobs da fila de uma entidade. `referencia` dos jobs tem a forma `<tipo>:<projeto_id>:<resto>`;
// `projeto_id` casa com o campo do job ou com o 2º trecho da referência; `referencia` casa por prefixo.
import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useFilaStore, type JobFila } from '@/stores/fila'

export interface FiltroJobs {
  projeto_id?: string
  tipo?: string
  referencia?: string
}

export function job_casa(j: JobFila, f: FiltroJobs): boolean {
  const partes = (j.referencia ?? '').split(':')
  if (f.tipo !== undefined && partes[0] !== f.tipo) return false
  if (f.projeto_id !== undefined && j.projeto_id !== f.projeto_id && partes[1] !== f.projeto_id) return false
  if (f.referencia !== undefined && !j.referencia?.startsWith(f.referencia)) return false
  return true
}

export function use_jobs_de(filtro: FiltroJobs): JobFila[] {
  const { projeto_id, tipo, referencia } = filtro
  const filtrar = useMemo(() => (jobs: JobFila[]) => jobs.filter((j) => job_casa(j, { projeto_id, tipo, referencia })), [projeto_id, tipo, referencia])
  return useFilaStore(useShallow((s) => filtrar(s.jobs)))
}
