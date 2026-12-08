// executor-jobs · 2.2b · Manipulador controlado pelo teste: registra o id do job em
// `iniciados` ao começar e só termina quando o teste chama `resolver(id)` ou `rejeitar(id, erro)`.
// executor-jobs · 2.3b · Guarda o `signal` de cada job em `signals` e rejeita ao ver o abort.
import type { ManipuladorJob } from '../../backend/modulos/ciclo_job'

export interface ManipuladorControlado {
  manipulador: ManipuladorJob
  iniciados: string[]
  signals: Map<string, AbortSignal>
  resolver(id: string): void
  rejeitar(id: string, erro: unknown): void
}

interface Adiado {
  promessa: Promise<void>
  resolver(): void
  rejeitar(erro: unknown): void
}

export function criar_manipulador_controlado(): ManipuladorControlado {
  const iniciados: string[] = []
  const adiados = new Map<string, Adiado>()
  const signals = new Map<string, AbortSignal>()

  // Criado sob demanda: o teste pode resolver antes de o job começar.
  const adiado = (id: string): Adiado => {
    let existente = adiados.get(id)
    if (!existente) {
      let resolver!: () => void
      let rejeitar!: (erro: unknown) => void
      const promessa = new Promise<void>((res, rej) => {
        resolver = res
        rejeitar = rej
      })
      existente = { promessa, resolver, rejeitar }
      adiados.set(id, existente)
    }
    return existente
  }

  return {
    manipulador: async ({ job, signal }) => {
      iniciados.push(job.id)
      signals.set(job.id, signal)
      const pendente = adiado(job.id)
      if (signal.aborted) pendente.rejeitar(new Error('abortado'))
      else signal.addEventListener('abort', () => pendente.rejeitar(new Error('abortado')), { once: true })
      try {
        await pendente.promessa
      } finally {
        // Liberado ao terminar: o mesmo id pode rodar de novo (retomar) com um adiado novo.
        if (adiados.get(job.id) === pendente) adiados.delete(job.id)
      }
    },
    iniciados,
    signals,
    resolver: (id) => adiado(id).resolver(),
    rejeitar: (id, erro) => adiado(id).rejeitar(erro),
  }
}
