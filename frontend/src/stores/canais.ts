// estudio-base · 4.1 · D9 · Store de canais: lista (com nº de séries), canal aberto e ações de cadastro,
// logo e referências. Leituras guardam o erro em `erro`; ações que alteram também relançam, para a tela
// mostrar o problema perto do formulário.
import { defineStore } from 'pinia'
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
} from '../api'

function mensagem(e: unknown, padrao: string): string {
  return e instanceof Error ? e.message : padrao
}

export const useCanaisStore = defineStore('canais', {
  state: () => ({
    lista: [] as CanalNaLista[],
    atual: null as CanalDetalhado | null,
    carregando: false,
    erro: null as string | null,
  }),
  actions: {
    // Aplica o canal devolvido pela API em `atual` e na linha da lista, preservando o que a resposta
    // não traz (`referencias` no atual, `num_series` na lista).
    aplicar(canal: Canal | CanalDetalhado): void {
      if (this.atual?.id === canal.id) {
        this.atual = { ...this.atual, ...canal }
      }
      const i = this.lista.findIndex((c) => c.id === canal.id)
      if (i >= 0) {
        const { referencias: _r, ...sem_refs } = canal as CanalDetalhado
        this.lista[i] = { ...this.lista[i], ...sem_refs }
      }
    },

    async carregar_lista(): Promise<void> {
      this.carregando = true
      this.erro = null
      try {
        this.lista = await listar_canais()
      } catch (e) {
        this.erro = mensagem(e, 'Erro ao carregar os canais.')
      } finally {
        this.carregando = false
      }
    },

    async abrir(id: string): Promise<void> {
      this.carregando = true
      this.erro = null
      try {
        this.atual = await ler_canal(id)
      } catch (e) {
        this.atual = null
        this.erro = mensagem(e, 'Erro ao abrir o canal.')
      } finally {
        this.carregando = false
      }
    },

    async criar(dados: DadosCanal & { nome: string }): Promise<Canal> {
      this.erro = null
      try {
        const canal = await criar_canal(dados)
        this.lista.push({ ...canal, num_series: 0 })
        return canal
      } catch (e) {
        this.erro = mensagem(e, 'Erro ao criar o canal.')
        throw e
      }
    },

    async salvar(id: string, dados: DadosCanal): Promise<Canal> {
      this.erro = null
      try {
        const canal = await editar_canal(id, dados)
        this.aplicar(canal)
        return canal
      } catch (e) {
        this.erro = mensagem(e, 'Erro ao salvar o canal.')
        throw e
      }
    },

    async trocar_logo(id: string, arquivo: Blob | File): Promise<Canal> {
      this.erro = null
      try {
        const canal = await enviar_logo(id, arquivo)
        this.aplicar(canal)
        return canal
      } catch (e) {
        this.erro = mensagem(e, 'Erro ao enviar o logo.')
        throw e
      }
    },

    async vincular(id: string, ids: string[]): Promise<CanalDetalhado> {
      this.erro = null
      try {
        const canal = await vincular_referencias(id, ids)
        if (this.atual === null || this.atual.id === id) this.atual = canal
        this.aplicar(canal)
        return canal
      } catch (e) {
        this.erro = mensagem(e, 'Erro ao vincular as referências.')
        throw e
      }
    },

    async excluir(id: string): Promise<void> {
      this.erro = null
      try {
        await excluir_canal(id)
        this.lista = this.lista.filter((c) => c.id !== id)
        if (this.atual?.id === id) this.atual = null
      } catch (e) {
        this.erro = mensagem(e, 'Erro ao excluir o canal.')
        throw e
      }
    },
  },
})
