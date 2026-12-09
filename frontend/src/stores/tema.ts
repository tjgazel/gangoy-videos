// F0 · T-1 · Estado do tema (claro/escuro), sincronizado com a API.
import { defineStore } from 'pinia'
import { definir_tema, obter_tema } from '../api'

type Tema = 'claro' | 'escuro'

// estudio-base (D1b/D3): as variáveis do kit novo ficam em `:root` (escuro) e `:root.claro`,
// então o tema claro é a classe `claro` no <html>. O Vuetify é trocado à parte, no App.vue.
// O tsconfig.node (que compila os testes) não tem a lib DOM: acesso mínimo ao <html>.
interface DocumentoMin {
  documentElement: { classList: { toggle(classe: string, forcar: boolean): boolean } }
}

export function aplicar_classe_tema(tema: Tema): void {
  const doc = (globalThis as unknown as { document?: DocumentoMin }).document
  doc?.documentElement.classList.toggle('claro', tema === 'claro')
}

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
        aplicar_classe_tema(tema)
      })
    },
    // Alterna claro↔escuro, persistindo na API antes de aplicar localmente.
    alternar(): Promise<void> {
      const novo: Tema = this.atual === 'claro' ? 'escuro' : 'claro'
      return definir_tema(novo).then(() => {
        this.atual = novo
        aplicar_classe_tema(novo)
      })
    },
  },
})
