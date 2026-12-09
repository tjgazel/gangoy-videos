// frontend-react · 3.1 · Store de canais: lista (com nº de séries), canal aberto e ações de cadastro,
// logo e referências. Leituras guardam o erro em `erro`; ações que alteram
// também relançam, para a tela mostrar o problema perto do formulário.
import { create } from 'zustand'
import {
  criar_canal,
  editar_canal,
  enviar_logo,
  excluir_canal,
  ler_canal,
  listar_canais,
  vincular_referencias,
  type Canal,
  type CanalDetalhado,
  type CanalNaLista,
  type DadosCanal,
} from '@/api'

function mensagem(e: unknown, padrao: string): string {
  return e instanceof Error ? e.message : padrao
}

interface EstadoCanais {
  lista: CanalNaLista[]
  atual: CanalDetalhado | null
  carregando: boolean
  erro: string | null
}

interface AcoesCanais {
  aplicar(canal: Canal | CanalDetalhado): void
  carregar_lista(): Promise<void>
  abrir(id: string): Promise<void>
  criar(dados: DadosCanal & { nome: string }): Promise<Canal>
  salvar(id: string, dados: DadosCanal): Promise<Canal>
  trocar_logo(id: string, arquivo: Blob | File): Promise<Canal>
  vincular(id: string, ids: string[]): Promise<CanalDetalhado>
  excluir(id: string): Promise<void>
}

// Zera nos testes com `useXStore.setState(estado_inicial_canais)` (sem `replace`, para manter as ações).
export const estado_inicial_canais: EstadoCanais = { lista: [], atual: null, carregando: false, erro: null }

// Contador dos pedidos de abrir(): só o último atualiza a store.
let ultimo_pedido = 0

export const useCanaisStore = create<EstadoCanais & AcoesCanais>()((set, get) => ({
  ...estado_inicial_canais,

  // Aplica o canal devolvido pela API em `atual` e na linha da lista, preservando o que a resposta
  // não traz (`referencias` no atual, `num_series` na lista).
  aplicar(canal) {
    const { atual, lista } = get()
    if (atual?.id === canal.id) set({ atual: { ...atual, ...canal } })
    const i = lista.findIndex((c) => c.id === canal.id)
    if (i >= 0) {
      const { referencias: _r, ...sem_refs } = canal as CanalDetalhado
      const nova = lista.slice()
      nova[i] = { ...lista[i], ...sem_refs }
      set({ lista: nova })
    }
  },

  async carregar_lista() {
    set({ carregando: true, erro: null })
    try {
      set({ lista: await listar_canais() })
    } catch (e) {
      set({ erro: mensagem(e, 'Erro ao carregar os canais.') })
    } finally {
      set({ carregando: false })
    }
  },

  async abrir(id) {
    // Guarda o id pedido: a resposta de um pedido superado (abrir x, depois y; x responde por último) é ignorada.
    const pedido = ++ultimo_pedido
    set({ carregando: true, erro: null })
    try {
      const canal = await ler_canal(id)
      if (pedido === ultimo_pedido) set({ atual: canal })
    } catch (e) {
      if (pedido === ultimo_pedido) set({ atual: null, erro: mensagem(e, 'Erro ao abrir o canal.') })
    } finally {
      if (pedido === ultimo_pedido) set({ carregando: false })
    }
  },

  async criar(dados) {
    set({ erro: null })
    try {
      const canal = await criar_canal(dados)
      set({ lista: [...get().lista, { ...canal, num_series: 0 }] })
      return canal
    } catch (e) {
      set({ erro: mensagem(e, 'Erro ao criar o canal.') })
      throw e
    }
  },

  async salvar(id, dados) {
    set({ erro: null })
    try {
      const canal = await editar_canal(id, dados)
      get().aplicar(canal)
      return canal
    } catch (e) {
      set({ erro: mensagem(e, 'Erro ao salvar o canal.') })
      throw e
    }
  },

  async trocar_logo(id, arquivo) {
    set({ erro: null })
    try {
      const canal = await enviar_logo(id, arquivo)
      get().aplicar(canal)
      return canal
    } catch (e) {
      set({ erro: mensagem(e, 'Erro ao enviar o logo.') })
      throw e
    }
  },

  async vincular(id, ids) {
    set({ erro: null })
    try {
      const canal = await vincular_referencias(id, ids)
      const { atual } = get()
      if (atual === null || atual.id === id) set({ atual: canal })
      get().aplicar(canal)
      return canal
    } catch (e) {
      set({ erro: mensagem(e, 'Erro ao vincular as referências.') })
      throw e
    }
  },

  async excluir(id) {
    set({ erro: null })
    try {
      await excluir_canal(id)
      const { atual } = get()
      set({ lista: get().lista.filter((c) => c.id !== id), atual: atual?.id === id ? null : atual })
    } catch (e) {
      set({ erro: mensagem(e, 'Erro ao excluir o canal.') })
      throw e
    }
  },
}))
