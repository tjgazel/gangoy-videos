// frontend-react · 3.1 · Recursos do dashboard: GPUs + recomendações.
// API fora do ar → `perfil` null e `falhou` true; a tela mostra a orientação.
import { create } from 'zustand'
import { obter_recursos, type ClassesSugestao, type GpuRecursos, type RecursosApi } from '@/api'

export type { ClassesSugestao, GpuRecursos, RecursosApi }

interface EstadoRecursos {
  perfil: RecursosApi | null
  // true quando a última carga falhou (a tela Sistema mostra "Tentar de novo").
  falhou: boolean
}

interface AcoesRecursos {
  // Getters como funções seletoras.
  gpus(): GpuRecursos[]
  tem_gpu(): boolean
  // Não lança na falha: marca `falhou` para a tela orientar.
  carregar(): Promise<void>
}

// Zera nos testes com `useXStore.setState(estado_inicial_recursos)` (sem `replace`, para manter as ações).
export const estado_inicial_recursos: EstadoRecursos = { perfil: null, falhou: false }

export const useRecursosStore = create<EstadoRecursos & AcoesRecursos>()((set, get) => ({
  ...estado_inicial_recursos,
  gpus: () => get().perfil?.gpus ?? [],
  tem_gpu: () => (get().perfil?.gpus.length ?? 0) > 0,
  carregar() {
    return obter_recursos()
      .then((recursos) => {
        set({ perfil: recursos, falhou: false })
      })
      .catch(() => {
        set({ falhou: true })
      })
  },
}))
