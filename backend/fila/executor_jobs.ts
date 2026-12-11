// executor-jobs · D-6 · Executor de jobs: um worker por chave de recurso (`gpu ?? 'compartilhada'`),
// criado sob demanda. Jobs do mesmo recurso rodam em série; recursos distintos, em paralelo.
// A fonte da verdade é o banco (sem fila em memória): o worker pega `proximo_pendente`
// (interativo antes de batch, FIFO) e roda por `executar_como_job`. Não importa nada de rotas/.
// kits-e-motores · 3.5 (D7) · Grupo do ComfyUI: render de imagem e de movimento entram com
// `gpu = 'comfyui'`; o worker de cada placa da lista pega os fixos nela (ex.: a voz) e os do
// grupo, salvo quando `placa_deve_esperar` manda deixar para outra placa ocupada. Um job por
// placa: voz e imagem na mesma placa dividem o mesmo worker (em série).
import type { DatabaseSync } from 'node:sqlite'
import { chave_recurso, escolher_gpu, GRUPO_COMFYUI, NOMES_GRUPO_COMFYUI, placa_deve_esperar, url_da_placa } from './agendador_gpu'
import { tempo_estimado_ms } from './tempo_estimado'
import { executar_como_job, type ManipuladorJob } from './ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import {
  ao_fechar_aplicacao,
  cancelar_executando,
  cancelar_pendente,
  criar_job,
  jobs_executando,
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
  // kits-e-motores · 3.5 (D7) · Lista efetiva de placas do ComfyUI (fixa ou função lida a cada
  // decisão); padrão ["0"]. Um worker por placa da lista pega os jobs do grupo.
  placas_comfyui?: readonly string[] | (() => readonly string[])
  // vozes-gratis · 4.4 · GPU da voz salva (chave `gpu_voz`; null/"auto" = automática), lida a cada `enfileirar`.
  gpu_voz?: string | null | (() => string | null)
  // kits-e-motores · 3.6 (D8) · URL do ComfyUI da placa na lista efetiva; padrão `url_da_placa`
  // (8188 + posição). Os testes do servidor trocam por um ComfyUI falso.
  url_placa?: (gpu: string, lista: readonly string[]) => string | null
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
  // apagar-serie · D1 · Resolve quando o manipulador do job terminou de fato (um job cancelado já consta
  // 'interrompido' enquanto o manipulador ainda encerra). Sem execução em curso, resolve já.
  aguardar_fim(id: string): Promise<void>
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
  const { banco, relogio, manipuladores, gpus, placas_comfyui, gpu_voz } = deps
  const url_placa = deps.url_placa ?? url_da_placa
  const workers = new Map<string, Promise<void>>()
  const controladores = new Map<string, AbortController>()
  const execucoes = new Map<string, Promise<unknown>>()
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

  const placas = (): readonly string[] => {
    const lista = typeof placas_comfyui === 'function' ? placas_comfyui() : placas_comfyui
    return lista && lista.length > 0 ? lista : ['0']
  }

  // kits-e-motores · 3.5 (D7) · A placa livre deixa o job do grupo quando outra placa ocupada da
  // lista o terminaria antes (médias de `tempo_estimado_ms`; null = empate, a livre pega).
  const deve_esperar = (placa: string, job: Job, lista: readonly string[]): boolean => {
    const ocupadas = jobs_executando(banco).flatMap((j) =>
      j.gpu !== null && j.gpu !== placa && lista.includes(j.gpu) ? [{ placa: j.gpu, nome: j.nome, iniciado_em: j.iniciado_em }] : [],
    )
    if (ocupadas.length === 0) return false
    return placa_deve_esperar({
      placa,
      agora: relogio.agora(),
      nome: job.nome,
      ocupadas,
      media: (nome, p) => tempo_estimado_ms(banco, nome, p, lista),
    })
  }

  // REGRA CRÍTICA: entre `proximo_pendente` e a marcação 'executando' (início síncrono de
  // `executar_como_job`) não pode haver await; e o `workers.delete` fica síncrono junto da
  // checagem de "sem pendente", senão um `enfileirar` nesse intervalo fica sem worker.
  // kits-e-motores · 3.5 (D7) · Reavaliação a cada fim de job: depois que este worker pega o
  // próximo (ou vê que não há), acorda as outras placas do grupo — a que esperava recalcula já
  // com esta placa ocupada de novo (ou livre), sem roubar o job que esta acabou de pegar.
  const laco = async (chave: string): Promise<void> => {
    let terminou_um = false
    try {
      while (true) {
        const lista = placas()
        const grupo = lista.includes(chave)
          ? { valor: GRUPO_COMFYUI, aceitar: (j: Job) => !deve_esperar(chave, j, lista) }
          : undefined
        const job = parando ? null : proximo_pendente(banco, chave, grupo)
        if (!job) {
          workers.delete(chave)
          if (terminou_um) acordar_grupo()
          return
        }
        const ctl = new AbortController()
        controladores.set(job.id, ctl)
        const execucao = executar_como_job(
          { banco, relogio },
          {
            job_id: job.id,
            signal: ctl.signal,
            gpu: grupo && job.gpu === GRUPO_COMFYUI ? chave : undefined,
            // Sem GPU detectada o job roda no recurso compartilhado (gpu null): 1ª placa da lista.
            url_placa: (gpu) => url_placa(gpu ?? lista[0], lista),
          },
          manipuladores[job.nome] ?? manipulador_ausente(job.nome),
        )
        execucoes.set(job.id, execucao)
        if (terminou_um) acordar_grupo()
        await execucao
        controladores.delete(job.id)
        execucoes.delete(job.id)
        resolver_aguardando(job.id)
        terminou_um = true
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

  // Acorda os workers das placas do grupo (os ocupados seguem no próprio laço).
  const acordar_grupo = (): void => {
    for (const placa of placas()) acordar(placa)
  }

  // Job do grupo acorda todas as placas da lista; os demais, o worker da sua chave.
  const acordar_do_job = (gpu: string | null): void => {
    if (gpu === GRUPO_COMFYUI) acordar_grupo()
    else acordar(chave_recurso(gpu))
  }

  return {
    enfileirar(pedido) {
      const job = criar_job(banco, {
        nome: pedido.nome,
        gpu: escolher_gpu(
          pedido.nome,
          typeof gpus === 'function' ? gpus() : gpus,
          typeof gpu_voz === 'function' ? gpu_voz() : gpu_voz,
        ),
        prioridade: pedido.prioridade,
        referencia: pedido.referencia,
        projeto_id: pedido.projeto_id,
        parametros: pedido.parametros,
      })
      acordar_do_job(job.gpu)
      return job
    },
    iniciar() {
      ao_fechar_aplicacao(banco, relogio.agora())
      const chaves = new Set(listar_jobs(banco).filter((j) => j.status === 'pendente').map((j) => j.gpu))
      for (const chave of chaves) acordar_do_job(chave)
    },
    async parar() {
      parando = true
      for (const ctl of controladores.values()) ctl.abort()
      await Promise.all(workers.values())
    },
    // kits-e-motores · 3.5 (D7) · Render que já gravou uma placa (reinício com 'executando' →
    // 'interrompido', ou erro) volta ao grupo: a placa livre do momento o pega de novo.
    retomar(id) {
      const atual = obter_job(banco, id)
      const ao_grupo = atual !== null && atual.gpu !== null && NOMES_GRUPO_COMFYUI.has(atual.nome)
      const job = retomar_job(banco, id, ao_grupo ? GRUPO_COMFYUI : undefined)
      if (!job) return null
      acordar_do_job(job.gpu)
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
    async aguardar_fim(id) {
      await execucoes.get(id)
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
