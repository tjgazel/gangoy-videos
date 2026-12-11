// F1 · T-5 · Job de gerar enredo na fila (C-5).
// executor-jobs · D-5/D-8 · O enredo é um manipulador do executor: a rota enfileira
// `gerar_enredo` interativo (com `projeto_id`) e espera `executor.aguardar`. O ciclo
// pendente → executando → concluido/erro (com SSE `job_atualizado`) fica com
// `executar_como_job`; aqui só a geração (Ollama → validação → banco; DT-5: substitui cenas).
import type { DatabaseSync } from 'node:sqlite'
import type { ManipuladorJob } from '../fila/ciclo_job'
import type { ExecutorJobs } from '../fila/executor_jobs'
import type { Job } from '../fila/fila_jobs'
import { ErroOperacional } from '../nucleo/erros'
import { gerar_cenas_bloco, gerar_plano, type FuncaoChatOllama } from './enredo'

export interface DepsJobEnredo {
  banco: DatabaseSync
  chat: FuncaoChatOllama
  // episodios-e-documento · D2 · O executor nasce depois dos manipuladores; é lido sob demanda
  // para encadear os jobs de episódio. Sem ele, a cadeia não segue (só a fase 1 roda).
  obter_executor?: () => ExecutorJobs
  // vozes-automaticas · 3.6 · Chamado ao fim dos jobs que montam o elenco, para dar voz a quem ficou sem ou
  // com voz repetida. Melhor esforço: a falha do disparo nunca derruba o job do enredo.
  disparar_vozes?: (projeto_id: string) => unknown
}

async function disparar_vozes(deps: DepsJobEnredo, projeto_id: string, signal: AbortSignal): Promise<void> {
  if (!deps.disparar_vozes || signal.aborted) return
  try { await deps.disparar_vozes(projeto_id) } catch { /* só adia a voz: o disparo repete no próximo boot */ }
}

export interface ParametrosGerarEnredo {
  projeto_id: string
  // 1.5: ajuste pedido pelo usuário; ausente quando não houver.
  instrucao?: string
}

function ler_projeto_id(parametros: unknown): string {
  const projeto_id = (parametros as Partial<ParametrosGerarEnredo> | null)?.projeto_id
  if (typeof projeto_id !== 'string' || !projeto_id) {
    throw new ErroOperacional('O job de enredo não indicou o projeto.', 'Gere o enredo de novo pela etapa Roteiro.')
  }
  return projeto_id
}

// 1.5: `instrucao` opcional nos parâmetros; vazia ou ausente vira undefined.
function ler_instrucao(parametros: unknown): string | undefined {
  const instrucao = (parametros as Partial<ParametrosGerarEnredo> | null)?.instrucao
  return typeof instrucao === 'string' && instrucao.trim() !== '' ? instrucao : undefined
}

// episodios-e-documento · D2 · Manipulador `gerar_enredo` (fase 1): parâmetros `{ projeto_id, instrucao? }`.
// Só grava o plano (enredo, episódios, cast; apaga as cenas): nenhum episódio é enfileirado aqui.
export function criar_manipulador_gerar_enredo(deps: DepsJobEnredo): ManipuladorJob {
  return async ({ parametros, reportar, signal }) => {
    const projeto_id = ler_projeto_id(parametros)
    const instrucao = ler_instrucao(parametros)
    reportar(10, 'Gerando plano do enredo')
    await gerar_plano(deps.banco, projeto_id, {
      chat: deps.chat, signal, reportar, instrucao,
    })
    await disparar_vozes(deps, projeto_id, signal)
  }
}

export interface ParametrosGerarCenasEpisodio {
  projeto_id: string
  episodio: number
  // 4.10 · D9: bloco do episódio (1-based); ausente = 1.
  bloco?: number
}

function ler_bloco(parametros: unknown): number {
  const k = (parametros as Partial<ParametrosGerarCenasEpisodio> | null)?.bloco
  if (k === undefined) return 1
  if (typeof k !== 'number' || !Number.isInteger(k) || k < 1) {
    throw new ErroOperacional('O job de cenas indicou um bloco inválido.', 'Gere o episódio de novo pela etapa Roteiro.')
  }
  return k
}

function ler_episodio(parametros: unknown): number {
  const n = (parametros as Partial<ParametrosGerarCenasEpisodio> | null)?.episodio
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 1) {
    throw new ErroOperacional('O job de cenas não indicou o episódio.', 'Gere o enredo de novo pela etapa Roteiro.')
  }
  return n
}

// episodios-e-documento · D2 · 4.10 · D9 · Manipulador `gerar_cenas_episodio` (fase 2):
// `{ projeto_id, episodio, bloco? }`. Gera as cenas do bloco k do episódio n e enfileira o bloco
// seguinte do mesmo episódio (depois do último, a cadeia acaba). Erro propaga (job em erro) e a cadeia para, com o que
// já foi gravado intacto.
export function criar_manipulador_gerar_cenas_episodio(deps: DepsJobEnredo): ManipuladorJob {
  return async ({ job, parametros, reportar, signal }) => {
    const projeto_id = ler_projeto_id(parametros)
    const n = ler_episodio(parametros)
    const k = ler_bloco(parametros)
    reportar(10, `Gerando cenas do episódio ${n} (bloco ${k})`)
    const { proximo } = await gerar_cenas_bloco(deps.banco, projeto_id, n, k, {
      chat: deps.chat,
      signal,
    })
    await disparar_vozes(deps, projeto_id, signal)
    if (!proximo || signal.aborted || !deps.obter_executor) return
    enfileirar_episodio(deps.obter_executor(), projeto_id, n, job.prioridade, proximo.bloco)
  }
}

// episodios-e-documento · D2 · 4.10 · Referência do job de cenas do bloco k do episódio n.
export function referencia_episodio(projeto_id: string, n: number, bloco = 1): string {
  return `enredo:${projeto_id}:ep_${n}_b${bloco}`
}

// episodios-e-documento · D2 · Enfileira `gerar_cenas_episodio` do episódio n (padrão interativo,
// como o enredo; GPU null = fila compartilhada). Reusado pela rota de regerar episódio (4.5).
export function enfileirar_episodio(
  executor: Pick<ExecutorJobs, 'enfileirar'>,
  projeto_id: string,
  n: number,
  prioridade: Job['prioridade'] = 'interativo',
  bloco = 1,
): Job {
  return executor.enfileirar({
    nome: 'gerar_cenas_episodio',
    prioridade,
    projeto_id,
    referencia: referencia_episodio(projeto_id, n, bloco),
    parametros: { projeto_id, episodio: n, bloco },
  })
}

// projetos-e-cast · D-7 · Referência do job de enredo de um projeto (a pipeline a procura).
export function referencia_enredo(projeto_id: string): string {
  return `enredo:${projeto_id}:final`
}

// projetos-e-cast · D-7 · Enfileira `gerar_enredo` interativo com `projeto_id` e a referência
// `enredo:<id>:final`; não espera. GPU: `escolher_gpu` dá null (fila compartilhada) ao enredo,
// então ele não ocupa a fila da GPU "0" do ComfyUI (o Ollama gerencia a própria VRAM).
// 1.5: `instrucao` (opcional) vai nos parâmetros do job só quando houver.
export function enfileirar_enredo(executor: ExecutorJobs, projeto_id: string, instrucao?: string): Job {
  const parametros: ParametrosGerarEnredo = instrucao !== undefined ? { projeto_id, instrucao } : { projeto_id }
  return executor.enfileirar({
    nome: 'gerar_enredo',
    prioridade: 'interativo',
    projeto_id,
    referencia: referencia_enredo(projeto_id),
    parametros,
  })
}
