// F0 · T-14 · Recursos do dashboard (C-13): GPUs (nome, VRAM total, livre) +
// recomendações por classe, carregadas na abertura da tela (GET /api/recursos).
// API fora do ar → `recursos` null; a tela mostra a orientação.
import { defineStore } from 'pinia'
import { obter_recursos, type ClassesSugestao, type GpuRecursos, type RecursosApi } from '../api'

// Os tipos vivem em api.ts; reexportados para quem já importava daqui.
export type { ClassesSugestao, GpuRecursos, RecursosApi }

export const useRecursosStore = defineStore('recursos', {
  state: () => ({
    perfil: null as RecursosApi | null,
    // true quando a última carga falhou (a tela Sistema mostra "Tentar de novo").
    falhou: false,
  }),
  getters: {
    gpus: (state): GpuRecursos[] => state.perfil?.gpus ?? [],
    tem_gpu: (state): boolean => (state.perfil?.gpus.length ?? 0) > 0,
  },
  actions: {
    // Carrega o perfil + classes. Não lança na falha: marca `falhou` para a tela orientar.
    carregar(): Promise<void> {
      return obter_recursos()
        .then((recursos) => {
          this.perfil = recursos
          this.falhou = false
        })
        .catch(() => {
          this.falhou = true
        })
    },
  },
})
