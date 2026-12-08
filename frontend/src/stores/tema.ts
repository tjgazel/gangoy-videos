// F0 · T-1 · Estado do tema (claro/escuro), sincronizado com a API.
import { defineStore } from 'pinia'
import { definir_tema, obter_tema } from '../api'

type Tema = 'claro' | 'escuro'

export const useTemaStore = defineStore('tema', {
  state: () => ({
    atual: 'escuro' as Tema,
    carregado: false,
  }),
  actions: {
    // Carrega o tema salvo na API (em falha de rede, mantém o padrão e avisa o caller).
    carregar(): Promise<void> {
      if (this.carregado) return Promise.resolve()
      return obter_tema().then((tema) => {
        this.atual = tema
        this.carregado = true
      })
    },
    // Alterna claro↔escuro, persistindo na API antes de aplicar localmente.
    alternar(): Promise<void> {
      const novo: Tema = this.atual === 'claro' ? 'escuro' : 'claro'
      return definir_tema(novo).then(() => {
        this.atual = novo
      })
    },
  },
})
