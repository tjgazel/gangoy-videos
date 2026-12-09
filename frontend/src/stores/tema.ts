// frontend-react · 3.1 · Estado do tema (claro/escuro), sincronizado com a API.
import { create } from 'zustand'
import { definir_tema, obter_tema } from '@/api'

export type Tema = 'claro' | 'escuro'

// O tema claro é a classe `claro` no <html> (as variáveis do kit ficam em `:root` e `:root.claro`).
export function aplicar_classe_tema(tema: Tema): void {
  document.documentElement.classList.toggle('claro', tema === 'claro')
}

interface EstadoTema {
  atual: Tema
  carregado: boolean
}

interface AcoesTema {
  carregar(): Promise<void>
  alternar(): Promise<void>
}

// Zera nos testes com `useXStore.setState(estado_inicial_tema)` (sem `replace`, para manter as ações).
export const estado_inicial_tema: EstadoTema = { atual: 'escuro', carregado: false }

export const useTemaStore = create<EstadoTema & AcoesTema>()((set, get) => ({
  ...estado_inicial_tema,
  // Carrega o tema salvo na API (em falha de rede, mantém o padrão e propaga o erro).
  carregar() {
    if (get().carregado) return Promise.resolve()
    return obter_tema().then((tema) => {
      set({ atual: tema, carregado: true })
      aplicar_classe_tema(tema)
    })
  },
  // Alterna claro↔escuro, persistindo na API antes de aplicar localmente.
  alternar() {
    const novo: Tema = get().atual === 'claro' ? 'escuro' : 'claro'
    return definir_tema(novo).then(() => {
      set({ atual: novo })
      aplicar_classe_tema(novo)
    })
  },
}))
