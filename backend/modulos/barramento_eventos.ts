// executor-jobs · D-2 · Barramento de eventos por instância do servidor (substitui o
// registro global de assinantes de rotas/evento.ts). Não importa nada de rotas/.

export type AssinanteEvento = (tipo: string, dados: unknown) => void

export interface BarramentoEventos {
  // Difunde o evento aos assinantes. Falha em um não alcança os demais.
  emitir(tipo: string, dados: unknown): void
  // Inscreve um consumidor; devolve a função de desinscrever.
  assinar(fn: AssinanteEvento): () => void
}

export function criar_barramento(): BarramentoEventos {
  const assinantes = new Set<AssinanteEvento>()
  return {
    emitir(tipo, dados) {
      for (const fn of [...assinantes]) {
        try {
          fn(tipo, dados)
        } catch {
          /* conexão morta: é desinscrita no próprio 'close' */
        }
      }
    },
    assinar(fn) {
      assinantes.add(fn)
      return () => {
        assinantes.delete(fn)
      }
    },
  }
}
