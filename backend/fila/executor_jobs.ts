// executor-jobs · D-6 · Executor de jobs: um worker por chave de recurso (`gpu ?? 'compartilhada'`),
// criado sob demanda. Jobs do mesmo recurso rodam em série; recursos distintos, em paralelo.
// A fonte da verdade é o banco (sem fila em memória): o worker pega `proximo_pendente`
// (interativo antes de batch, FIFO) e roda por `executar_como_job`. Não importa nada de rotas/.
import type { DatabaseSync } from 'node:sqlite'
import { chave_recurso, escolher_gpu } from './agendador_gpu'
import { executar_como_job, type ManipuladorJob } from './ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import {
  ao_fechar_aplicacao,
  cancelar_executando,
  cancelar_pendente,
  criar_job,
  listar_jobs,
  obter_job,
  proximo_pendente,
  retomar_job,
  type Job,
  type PrioridadeJob,
  type StatusJob,
} from './fila_jobs'
import type { Gpu } from '../sistema/perfil_recursos'
import type { Relogio } from '../nucleo/relogio'

export interface DepsExecutor {
  banco: DatabaseSync
  relogio: Relogio
  manipuladores: Partial<Record<string, ManipuladorJob>>
  // Lista fixa ou função lida a cada `enfileirar` (o servidor lê da fonte de recursos sob demanda).
  gpus: ReadonlyArray<Pick<Gpu, 'vram_livre_gb'>> | (() => ReadonlyArray<Pick<Gpu, 'vram_livre_gb'>>)
  // movimento-real-comfyui · D9 · GPU do ComfyUI (texto fixo ou função lida a cada `enfileirar`); padrão "0".
  gpu_comfyui?: string | (() => string)
  // vozes-gratis · 4.4 · GPU da voz salva (chave `gpu_voz`; null/"auto" = automática), lida a cada `enfileirar`.
  gpu_voz?: string | null | (() => string | null)
}

export interface PedidoJob {
  nome: string
  parametros?: unknown
  prioridade?: PrioridadeJob
  referencia?: string | null
  projeto_id?: string | null
}

export interface ExecutorJobs {
  // Grava o job 'pendente' na GPU escolhida e acorda o worker do recurso.
  enfileirar(pedido: PedidoJob): Job
  // Resolve quando o job chega a um estado final ('concluido', 'erro' ou 'interrompido').
  aguardar(id: string): Promise<Job>
  // Pendente → 'interrompido' (nunca executa); executando → 'interrompido' e abort no
  // manipulador. Já final ou inexistente → null (a rota responde 409/404).
  cancelar(id: string): Job | null
  // Boot: o que ficou 'executando' (crash sem `parar`) vira 'interrompido' e os recursos
  // com pendentes são acordados.
  iniciar(): void
  // 'interrompido' → 'pendente' (progresso, etapa, falha e `cancelado_em` limpos) e acorda o
  // worker do recurso; os `parametros` gravados são reusados. Outro estado → null.
  retomar(id: string): Job | null
  // Encerramento: não pega mais pendentes, aborta os executando e espera os workers (os jobs
  // ficam 'interrompido' pelo `executar_como_job`). Chamar antes de fechar o banco.
  parar(): Promise<void>
}

// executor-jobs · D-6 · Job sem manipulador registrado termina 'erro' (o worker segue).
function manipulador_ausente(nome: string): ManipuladorJob {
  return async () => {
    throw new ErroOperacional(
      `Não há manipulador para o job "${nome}".`,
      'Atualize o app; se persistir, informe o nome do job no relato do problema.',
    )
  }
}

const ESTADOS_FINAIS: ReadonlySet<StatusJob> = new Set(['concluido', 'erro', 'interrompido'])

export function criar_executor(deps: DepsExecutor): ExecutorJobs {
  const { banco, relogio, manipuladores, gpus, gpu_comfyui, gpu_voz } = deps
  const workers = new Map<string, Promise<void>>()
  const controladores = new Map<string, AbortController>()
  const aguardando = new Map<string, Array<(job: Job) => void>>()
  let parando = false

  const resolver_aguardando = (id: string): void => {
    const lista = aguardando.get(id)
    if (!lista) return
    const job = obter_job(banco, id)
    if (!job || !ESTADOS_FINAIS.has(job.status)) return
    aguardando.delete(id)
    for (const resolver of lista) resolver(job)
  }

  // REGRA CRÍTICA: entre `proximo_pendente` e a marcação 'executando' (início síncrono de
  // `executar_como_job`) não pode haver await; e o `workers.delete` fica síncrono junto da
  // checagem de "sem pendente", senão um `enfileirar` nesse intervalo fica sem worker.
  const laco = async (chave: string): Promise<void> => {
    try {
      while (true) {
        const job = parando ? null : proximo_pendente(banco, chave)
        if (!job) {
          workers.delete(chave)
          return
        }
        const ctl = new AbortController()
        controladores.set(job.id, ctl)
        await executar_como_job({ banco, relogio }, { job_id: job.id, signal: ctl.signal }, manipuladores[job.nome] ?? manipulador_ausente(job.nome))
        controladores.delete(job.id)
        resolver_aguardando(job.id)
      }
    } catch (erro: unknown) {
      // Só o banco falha aqui (`executar_como_job` nunca lança): libera o recurso.
      workers.delete(chave)
      console.error(erro)
    }
  }

  const acordar = (chave: string): void => {
    if (parando || workers.has(chave)) return
    // Registra antes de chamar `laco`: sem pendente, ele termina (e faz o delete) de forma
    // síncrona, e um `set` depois deixaria um worker fantasma na chave.
    let terminou!: () => void
    workers.set(chave, new Promise<void>((resolve) => { terminou = resolve }))
    void laco(chave).finally(terminou)
  }

  return {
    enfileirar(pedido) {
      const job = criar_job(banco, {
        nome: pedido.nome,
        gpu: escolher_gpu(
          pedido.nome,
          typeof gpus === 'function' ? gpus() : gpus,
          typeof gpu_comfyui === 'function' ? gpu_comfyui() : gpu_comfyui,
          typeof gpu_voz === 'function' ? gpu_voz() : gpu_voz,
        ),
        prioridade: pedido.prioridade,
        referencia: pedido.referencia,
        projeto_id: pedido.projeto_id,
        parametros: pedido.parametros,
      })
      acordar(chave_recurso(job.gpu))
      return job
    },
    iniciar() {
      ao_fechar_aplicacao(banco, relogio.agora())
      const chaves = new Set(listar_jobs(banco).filter((j) => j.status === 'pendente').map((j) => chave_recurso(j.gpu)))
      for (const chave of chaves) acordar(chave)
    },
    async parar() {
      parando = true
      for (const ctl of controladores.values()) ctl.abort()
      await Promise.all(workers.values())
    },
    retomar(id) {
      const job = retomar_job(banco, id)
      if (!job) return null
      acordar(chave_recurso(job.gpu))
      return job
    },
    cancelar(id) {
      const agora = relogio.agora()
      const pendente = cancelar_pendente(banco, id, agora)
      if (pendente) {
        resolver_aguardando(id)
        return pendente
      }
      // Um único UPDATE com guarda decide a corrida cancelar × concluir: só quem muda a linha
      // anuncia. O abort vem depois, já com o estado final gravado.
      const executando = cancelar_executando(banco, id, agora)
      if (!executando) return null
      controladores.get(id)?.abort()
      return executando
    },
    aguardar(id) {
      const job = obter_job(banco, id)
      if (job && ESTADOS_FINAIS.has(job.status)) return Promise.resolve(job)
      return new Promise<Job>((resolve) => {
        const lista = aguardando.get(id) ?? []
        lista.push(resolve)
        aguardando.set(id, lista)
      })
    },
  }
}
