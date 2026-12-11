// apagar-serie · D1 · Exclusão da série: cancela os jobs, espera os que rodam, apaga o banco e a pasta.
import { rmSync } from 'node:fs'
import type { DatabaseSync } from 'node:sqlite'
import type { RespostaApagarSerie, ResumoExclusaoSerie } from '../../compartilhado/contratos'
import type { ExecutorJobs } from '../fila/executor_jobs'
import { ErroOperacional } from '../nucleo/erros'
import { pasta_projeto } from '../nucleo/caminhos'
import { excluir_projeto, obter_projeto } from './projetos'

export interface DepsApagarSerie {
  banco: DatabaseSync
  executor: ExecutorJobs
  workspace: string
  // Teto da espera pelos jobs em execução (padrão 10 s; os testes baixam).
  espera_max_ms?: number
}

const ESPERA_MAX_PADRAO_MS = 10_000

// Espera `promessa` até `ms`; devolve false se o tempo acabou antes.
async function esperar_ate(promessa: Promise<unknown>, ms: number): Promise<boolean> {
  let relogio: ReturnType<typeof setTimeout> | undefined
  const tempo = new Promise<false>((resolve) => { relogio = setTimeout(() => resolve(false), ms) })
  try {
    return await Promise.race([promessa.then(() => true as const), tempo])
  } finally {
    clearTimeout(relogio)
  }
}

// apagar-serie · D3 · O que a exclusão apaga, sem mudar nada. Série inexistente → null.
export function resumo_exclusao(banco: DatabaseSync, id: string): ResumoExclusaoSerie | null {
  const projeto = obter_projeto(banco, id)
  if (!projeto) return null
  const contar = (sql: string): number => Number((banco.prepare(sql).get(id) as { n: number | bigint }).n)
  return {
    titulo: projeto.titulo,
    canal_id: projeto.canal_id ?? null,
    episodios: contar('SELECT COUNT(*) AS n FROM episodios WHERE projeto_id = ?'),
    audios: contar("SELECT COUNT(*) AS n FROM cenas WHERE projeto_id = ? AND voz_audio IS NOT NULL AND voz_audio <> ''"),
    vozes_sem_dono: nomes_das_vozes(banco, id),
    jobs_ativos: contar("SELECT COUNT(*) AS n FROM jobs WHERE projeto_id = ? AND status IN ('pendente', 'executando')"),
  }
}

function nomes_das_vozes(banco: DatabaseSync, id: string): string[] {
  return (banco.prepare('SELECT nome FROM vozes_locais WHERE projeto_id = ? ORDER BY nome').all(id) as { nome: string }[]).map((v) => v.nome)
}

export async function apagar_serie(deps: DepsApagarSerie, id: string): Promise<RespostaApagarSerie> {
  const { banco, executor, workspace } = deps
  const projeto = obter_projeto(banco, id)
  if (!projeto) throw new ErroOperacional('Projeto não encontrado.', 'Atualize a lista de séries.', 404)

  const ativos = banco
    .prepare("SELECT id, status FROM jobs WHERE projeto_id = ? AND status IN ('pendente', 'executando')")
    .all(id) as { id: string; status: string }[]
  let jobs_cancelados = 0
  const em_execucao: string[] = []
  for (const job of ativos) {
    if (executor.cancelar(job.id)) jobs_cancelados += 1
    if (job.status === 'executando') em_execucao.push(job.id)
  }
  if (em_execucao.length > 0) {
    const fim = Promise.all(em_execucao.map((j) => executor.aguardar_fim(j)))
    if (!(await esperar_ate(fim, deps.espera_max_ms ?? ESPERA_MAX_PADRAO_MS))) {
      throw new ErroOperacional(
        'Um job desta série ainda está em execução e não parou a tempo.',
        'Espere o job terminar ou cancele-o na Fila e tente apagar de novo.',
        409,
      )
    }
  }

  // As vozes da série não saem: a migração 007 as deixa sem dono (`ON DELETE SET NULL`). Os nomes vão na resposta.
  const vozes_sem_dono = nomes_das_vozes(banco, id)
  excluir_projeto(banco, id)
  // A pasta `projetos/<alias>` sai junto; sem alias válido não apaga nada (nunca a pasta `projetos`).
  const alias = projeto.alias
  if (alias && !alias.includes('/') && !alias.includes('\\') && alias !== '.' && alias !== '..') {
    try {
      rmSync(pasta_projeto(workspace, alias), { recursive: true, force: true })
    } catch (erro: unknown) {
      // No Windows um arquivo aberto pode impedir; o banco já foi apagado, então só avisa.
      console.warn(`Não foi possível apagar a pasta da série "${alias}":`, erro)
    }
  }
  return { ok: true, jobs_cancelados, vozes_sem_dono }
}
