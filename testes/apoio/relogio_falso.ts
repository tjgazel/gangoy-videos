// executor-jobs · D-3 · Relógio falso: o tempo só anda com `avancar(ms)`, que dispara os
// intervalos e resolve os `esperar` vencidos, na ordem do tempo.
import type { Relogio } from '../../backend/modulos/relogio'

export interface RelogioFalso extends Relogio {
  avancar(ms: number): Promise<void>
  // Quantos intervalos (`a_cada`) ainda estão ativos.
  intervalos_ativos(): number
}

interface Tarefa {
  quando: number
  ordem: number
  executar: () => void
  // Intervalo: reagenda após disparar.
  intervalo?: number
}

export function criar_relogio_falso(inicio = 0): RelogioFalso {
  let agora = inicio
  let ordem = 0
  const tarefas = new Set<Tarefa>()

  return {
    agora: () => agora,
    a_cada(ms, fn) {
      const t: Tarefa = { quando: agora + ms, ordem: ordem++, executar: fn, intervalo: ms }
      tarefas.add(t)
      return () => {
        tarefas.delete(t)
      }
    },
    esperar(ms, signal) {
      return new Promise<void>((resolve) => {
        if (signal?.aborted) {
          resolve()
          return
        }
        const t: Tarefa = {
          quando: agora + ms,
          ordem: ordem++,
          executar: () => {
            signal?.removeEventListener('abort', abortar)
            resolve()
          },
        }
        const abortar = (): void => {
          tarefas.delete(t)
          resolve()
        }
        signal?.addEventListener('abort', abortar, { once: true })
        tarefas.add(t)
      })
    },
    intervalos_ativos: () => [...tarefas].filter((t) => t.intervalo !== undefined).length,
    async avancar(ms) {
      const alvo = agora + ms
      for (;;) {
        const vencidas = [...tarefas].filter((t) => t.quando <= alvo)
        if (vencidas.length === 0) break
        vencidas.sort((a, b) => a.quando - b.quando || a.ordem - b.ordem)
        const t = vencidas[0]
        agora = Math.max(agora, t.quando)
        if (t.intervalo !== undefined) {
          t.quando += t.intervalo
          t.ordem = ordem++
        } else {
          tarefas.delete(t)
        }
        t.executar()
        // Deixa as continuações das promessas resolvidas rodarem antes do próximo disparo.
        await Promise.resolve()
      }
      agora = alvo
      await Promise.resolve()
    },
  }
}
