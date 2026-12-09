// Formatação de horários e duração dos jobs (histórico da fila).
import type { JobResposta } from '@/api'

export function hora(ms?: number | null): string {
  if (!ms) return '—'
  return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export function duracao(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const seg = s % 60
  if (h > 0) return `${h} h ${m} min`
  if (m > 0) return `${m} min ${seg} s`
  return `${seg} s`
}

export function termino(job: Pick<JobResposta, 'criado_em' | 'finalizado_em'>): string {
  if (!job.finalizado_em) return ''
  const base = `terminou ${hora(job.finalizado_em)}`
  // Jobs anteriores à migration 019 têm término = criação: sem duração real, só a hora.
  return job.criado_em && job.finalizado_em > job.criado_em
    ? `${base} · ${duracao(job.finalizado_em - job.criado_em)}`
    : base
}

export const FINALIZADOS = ['concluido', 'erro', 'interrompido']
export const RETOMAVEIS = ['erro', 'interrompido']
