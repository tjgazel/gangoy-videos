// F1 · T-6 · Store de projetos (C-6): lista carregada na abertura da tela.
import { defineStore } from 'pinia'
import { listar_projetos, type Projeto } from '../api'

export const useProjetosStore = defineStore('projetos', {
  state: () => ({
    lista: [] as Projeto[],
    carregando: false,
    erro: null as string | null,
  }),
  getters: {
    tem_projetos: (s) => s.lista.length > 0,
  },
  actions: {
    carregar(): Promise<void> {
      this.carregando = true
      this.erro = null
      return listar_projetos()
        .then((p) => { this.lista = p })
        .catch((e: unknown) => {
          this.erro = e instanceof Error ? e.message : 'Erro ao carregar projetos.'
        })
        .finally(() => { this.carregando = false })
    },
  },
})
