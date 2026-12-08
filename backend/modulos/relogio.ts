// executor-jobs · D-3 · Relógio injetável: o executor e o SSE dependem dele, e os testes
// trocam o tempo real por um relógio falso (testes/apoio/relogio_falso.ts).

export interface Relogio {
  agora(): number
  // Chama `fn` a cada `ms`; devolve a função que para o intervalo.
  a_cada(ms: number, fn: () => void): () => void
  // Resolve após `ms`; se `signal` abortar antes, resolve na hora.
  esperar(ms: number, signal?: AbortSignal): Promise<void>
}

export const relogio_real: Relogio = {
  agora: () => Date.now(),
  a_cada(ms, fn) {
    const timer = setInterval(fn, ms)
    return () => clearInterval(timer)
  },
  esperar(ms, signal) {
    return new Promise<void>((resolve) => {
      if (signal?.aborted) {
        resolve()
        return
      }
      const terminar = (): void => {
        clearTimeout(timer)
        signal?.removeEventListener('abort', terminar)
        resolve()
      }
      const timer = setTimeout(terminar, ms)
      signal?.addEventListener('abort', terminar, { once: true })
    })
  },
}
