// descobrir-canais · 4.6 · Encadeamento dos jobs do radar (design D8; spec radar-nichos: "Triagem
// automática e avulsa" e "Parecer da IA local"). Ao fim de `descobrir_canais`, enfileira a triagem dos
// 15 melhores de cada idioma ainda sem triagem (ou o parecer direto, se não há o que triar). O último
// `triar_canal` da busca recalcula a fatia dark do painel e enfileira `avaliar_nicho`. A triagem avulsa
// ("Avaliar") não leva a busca nos parâmetros e por isso nunca dispara o parecer.
import type { DatabaseSync } from 'node:sqlite'
import { IDIOMAS_RADAR, type Candidato } from '../../compartilhado/contratos/radar'
import type { ManipuladorJob } from '../fila/ciclo_job'
import type { ExecutorJobs } from '../fila/executor_jobs'
import { listar_jobs, type Job } from '../fila/fila_jobs'
import { NOME_JOB_AVALIAR_NICHO, referencia_avaliar_nicho } from './job_avaliar_nicho'
import { NOME_JOB_TRIAR_CANAL, referencia_triar_canal } from './job_triar_canal'
import { calcular_painel } from './painel_nicho'
import type { Radar } from './radar'

export const TRIAGENS_POR_IDIOMA = 15

export interface DepsEncadeamento {
  banco: DatabaseSync
  radar: Pick<Radar, 'obter_busca' | 'obter_tema' | 'listar_candidatos' | 'gravar_painel'>
  // Lido sob demanda: o executor nasce depois dos manipuladores.
  obter_executor: () => Pick<ExecutorJobs, 'enfileirar'>
  agora: () => number
}

const busca_dos_parametros = (parametros: unknown): string | null => {
  const id = (parametros as { busca_id?: unknown } | null)?.busca_id
  return typeof id === 'string' && id ? id : null
}

// Referência da busca na fila (uma por tema: só há uma busca em andamento por vez).
export function referencia_descobrir_canais(tema_id: string): string {
  return `radar:${tema_id}`
}

export function job_ativo(banco: DatabaseSync, nome: string, referencia: string, status: Job['status'][]): Job | undefined {
  return listar_jobs(banco).find((j) => j.nome === nome && j.referencia === referencia && status.includes(j.status))
}

// Triagem de um candidato; um job já pendente ou executando do mesmo candidato é reaproveitado.
// `busca_id` liga a triagem à busca que a pediu (o fim da última dispara o parecer).
export function enfileirar_triagem(o: {
  banco: DatabaseSync
  executor: Pick<ExecutorJobs, 'enfileirar'>
  candidato: Pick<Candidato, 'id' | 'tema_id' | 'canal_yt_id'>
  busca_id?: string
}): { job: Job; novo: boolean } {
  const referencia = referencia_triar_canal(o.candidato.tema_id, o.candidato.canal_yt_id)
  const ativo = job_ativo(o.banco, NOME_JOB_TRIAR_CANAL, referencia, ['pendente', 'executando'])
  if (ativo) return { job: ativo, novo: false }
  const job = o.executor.enfileirar({
    nome: NOME_JOB_TRIAR_CANAL,
    prioridade: 'batch',
    projeto_id: null,
    referencia,
    parametros: o.busca_id ? { candidato_id: o.candidato.id, busca_id: o.busca_id } : { candidato_id: o.candidato.id },
  })
  return { job, novo: true }
}

// Parecer do tema; um pendente já basta (ele lê os dados no momento em que roda). Um em execução não, porque
// pode ter lido os candidatos antes de a triagem terminar.
export function enfileirar_parecer(o: { banco: DatabaseSync; executor: Pick<ExecutorJobs, 'enfileirar'>; tema_id: string }): Job {
  const referencia = referencia_avaliar_nicho(o.tema_id)
  return (
    job_ativo(o.banco, NOME_JOB_AVALIAR_NICHO, referencia, ['pendente']) ??
    o.executor.enfileirar({ nome: NOME_JOB_AVALIAR_NICHO, prioridade: 'batch', projeto_id: null, referencia, parametros: { tema_id: o.tema_id } })
  )
}

// Fim de uma busca que concluiu: triagem dos 15 melhores por idioma (sem descartados) que ainda não
// foram triados; se nenhuma triagem entrou na fila, o parecer vai direto.
export function encadear_descobrir_canais(manipulador: ManipuladorJob, deps: DepsEncadeamento): ManipuladorJob {
  return async (apoio) => {
    await manipulador(apoio)
    const busca_id = busca_dos_parametros(apoio.parametros)
    const busca = busca_id ? deps.radar.obter_busca(busca_id) : null
    if (!busca_id || !busca) return
    const executor = deps.obter_executor()
    const candidatos = deps.radar.listar_candidatos(busca.tema_id).filter((c) => c.estado !== 'descartado')
    let enfileiradas = 0
    for (const idioma of IDIOMAS_RADAR) {
      // Sem thumbnail na amostra não há o que triar.
      const melhores = candidatos.filter((c) => c.idioma === idioma && c.amostra.some((v) => v.thumbnail)).slice(0, TRIAGENS_POR_IDIOMA)
      for (const candidato of melhores.filter((c) => c.triagem === null)) {
        if (enfileirar_triagem({ banco: deps.banco, executor, candidato, busca_id }).novo) enfileiradas++
      }
    }
    if (enfileiradas === 0) enfileirar_parecer({ banco: deps.banco, executor, tema_id: busca.tema_id })
  }
}

// Fim de uma triagem pedida por uma busca (com sucesso ou erro; cancelada não conta): se não resta
// outra da mesma busca pendente ou executando, recalcula a fatia dark do painel e pede o parecer.
export function encadear_triar_canal(manipulador: ManipuladorJob, deps: DepsEncadeamento): ManipuladorJob {
  return async (apoio) => {
    try {
      await manipulador(apoio)
    } finally {
      const busca_id = busca_dos_parametros(apoio.parametros)
      if (busca_id && !apoio.signal.aborted) fechar_triagem(deps, busca_id, apoio.job.id)
    }
  }
}

function fechar_triagem(deps: DepsEncadeamento, busca_id: string, job_id: string): void {
  const restantes = listar_jobs(deps.banco).some(
    (j) => j.nome === NOME_JOB_TRIAR_CANAL && j.id !== job_id && (j.status === 'pendente' || j.status === 'executando') && busca_dos_parametros(j.parametros && JSON.parse(j.parametros)) === busca_id,
  )
  const busca = deps.radar.obter_busca(busca_id)
  const tema = busca ? deps.radar.obter_tema(busca.tema_id) : null
  if (restantes || !tema) return
  deps.radar.gravar_painel(busca_id, calcular_painel(deps.radar.listar_candidatos(tema.id), tema.idiomas, deps.agora()))
  enfileirar_parecer({ banco: deps.banco, executor: deps.obter_executor(), tema_id: tema.id })
}
