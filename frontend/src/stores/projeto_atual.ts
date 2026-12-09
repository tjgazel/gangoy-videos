// Projeto aberto no layout de etapas: projeto, cenas, personagens e o estado de cada etapa.
// O `layout_projeto` chama `carregar(id)`; as etapas chamam `recarregar_pipeline()` após ações.
import { defineStore } from 'pinia'
import type { Etapa, IdEtapa } from '@compartilhado/contratos'
import {
  listar_cenas,
  listar_episodios,
  listar_personagens,
  obter_estado_render,
  obter_estado_voz,
  obter_pipeline,
  obter_projeto,
} from '../api'
import type { Cena, EpisodioApi, EstadoRender, EstadoVoz, Personagem, Projeto } from '../api'
import { useFilaStore, type JobFila } from './fila'

// Último job de cada tipo por cena do projeto atual (design D-10).
export interface JobsDaCena {
  imagem?: JobFila
  video?: JobFila
  voz?: JobFila
}
const TIPOS_CENA = ['imagem', 'video', 'voz'] as const

// Mantém o mais recente por `criado_em`; empate (ou ausência) fica com o que chegou depois.
function mais_recente(atual: JobFila | undefined, candidato: JobFila): JobFila {
  if (!atual) return candidato
  return (candidato.criado_em ?? 0) >= (atual.criado_em ?? 0) ? candidato : atual
}

// Observador da fila deste store (trocado a cada `carregar`, para não acumular).
let desligar_observador: (() => void) | null = null

// Primeira etapa que não está pronta nem bloqueada; tudo pronto -> montagem; sem etapas -> roteiro.
export function primeira_etapa(etapas: Etapa[]): IdEtapa {
  if (etapas.length === 0) return 'roteiro'
  const alvo = etapas.find((e) => e.estado !== 'pronta' && e.estado !== 'bloqueada')
  return alvo ? alvo.id : 'montagem'
}

// Vozes e falantes só enxergam personagens (fichas sem tipo contam como personagem).
function so_personagem(f: Personagem): boolean {
  return !f.tipo || f.tipo === 'personagem'
}

function mensagem_de(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export const useProjetoAtualStore = defineStore('projeto_atual', {
  state: () => ({
    id: null as string | null,
    projeto: null as Projeto | null,
    cenas: [] as Cena[],
    // Todas as fichas (personagem, objeto, cenário); `personagens` guarda só as de tipo personagem.
    fichas: [] as Personagem[],
    personagens: [] as Personagem[],
    // Episódios do plano e se o plano foi aprovado (a falha da listagem não derruba o carregamento).
    episodios: [] as EpisodioApi[],
    plano_aprovado: false,
    etapas: [] as Etapa[],
    carregando: false,
    erro: null as string | null,
    // Estado de mídia (arquivos presentes) das etapas Render e Voz; recarregado quando um job
    // do projeto conclui, no lugar do antigo polling de 5 s.
    estado_render: null as EstadoRender | null,
    estado_voz: null as EstadoVoz | null,
  }),
  getters: {
    // Por ordem da cena: o último job de imagem, vídeo e voz cuja referência é
    // `<tipo>:<projeto_id>:cena_<ordem>`. Jobs de outros projetos são ignorados.
    cenas_jobs(state): Record<number, JobsDaCena> {
      const resultado: Record<number, JobsDaCena> = {}
      if (!state.id) return resultado
      for (const job of useFilaStore().jobs) {
        const ref = job.referencia
        if (!ref) continue
        for (const tipo of TIPOS_CENA) {
          const prefixo: string = `${tipo}:${state.id}:cena_`
          if (!ref.startsWith(prefixo)) continue
          const ordem = Number(ref.slice(prefixo.length))
          if (!Number.isInteger(ordem)) continue
          const da_cena = (resultado[ordem] ??= {})
          da_cena[tipo] = mais_recente(da_cena[tipo], job)
        }
      }
      return resultado
    },
    // voz-exclusiva-personagem · 5.1 · Nomes dos personagens sem voz no modo "personagens" (vazio no
    // narrado). Mesma regra de `pendencias_voz` do backend; reage na hora à edição dos personagens.
    personagens_sem_voz(state): string[] {
      if (state.projeto?.modo_voz !== 'personagens') return []
      return state.personagens.filter((p) => !p.voz?.trim()).map((p) => p.nome)
    },
    // D10 · Imagem da cena: presença e versão (`mtimeMs`) para a URL da prévia. Sem estado, ausente.
    imagem_cena(state): (ordem: number) => { presente: boolean; atualizado_em: number | null } {
      return (ordem: number) => {
        const c = state.estado_render?.cenas.find((x) => x.ordem === ordem)
        return { presente: c?.imagem ?? false, atualizado_em: c?.imagem_atualizada_em ?? null }
      }
    },
    // video-ken-burns · Vídeo da cena: presença e versão (`?v=` de `video_url`) para a prévia.
    video_cena(state): (ordem: number) => { presente: boolean; atualizado_em: number | null } {
      return (ordem: number) => {
        const c = state.estado_render?.cenas.find((x) => x.ordem === ordem)
        const v = Number(c?.video_url?.split('?v=')[1])
        return { presente: !!c?.video_url, atualizado_em: Number.isFinite(v) ? v : null }
      }
    },
    // projetos-e-cast · Último job da geração do enredo (`enredo:<id>:final`).
    job_enredo(state): JobFila | undefined {
      if (!state.id) return undefined
      const ref: string = `enredo:${state.id}:final`
      let achado: JobFila | undefined
      for (const job of useFilaStore().jobs) {
        if (job.referencia === ref) achado = mais_recente(achado, job)
      }
      return achado
    },
    // resumo-fiel-documento · 4.2 · Último job da extração de fatos (`fatos:<id>`).
    job_fatos(state): JobFila | undefined {
      if (!state.id) return undefined
      const ref: string = `fatos:${state.id}`
      let achado: JobFila | undefined
      for (const job of useFilaStore().jobs) {
        if (job.referencia === ref) achado = mais_recente(achado, job)
      }
      return achado
    },
    // Último job da exportação final (`export:<id>:final`).
    job_export(state): JobFila | undefined {
      if (!state.id) return undefined
      const ref: string = `export:${state.id}:final`
      let achado: JobFila | undefined
      for (const job of useFilaStore().jobs) {
        if (job.referencia === ref) achado = mais_recente(achado, job)
      }
      return achado
    },
  },
  actions: {
    async carregar(id: string): Promise<void> {
      this.id = id
      this.ligar_fila()
      this.carregando = true
      this.erro = null
      try {
        const [projeto, cenas, personagens, pipeline, lista_episodios] = await Promise.all([
          obter_projeto(id),
          listar_cenas(id),
          listar_personagens(id),
          obter_pipeline(id),
          // Listagem de episódios opcional: falha não derruba o carregamento do projeto.
          listar_episodios(id).catch(() => null),
        ])
        if (this.id !== id) return // outro projeto foi aberto no meio do caminho
        this.projeto = projeto
        this.cenas = [...cenas].sort((a, b) => a.ordem - b.ordem)
        this.fichas = personagens
        this.personagens = personagens.filter(so_personagem)
        this.etapas = pipeline.etapas
        if (lista_episodios) {
          this.episodios = lista_episodios.episodios
          this.plano_aprovado = lista_episodios.plano_aprovado
        }
      } catch (e) {
        if (this.id !== id) return
        this.projeto = null
        this.cenas = []
        this.fichas = []
        this.personagens = []
        this.etapas = []
        this.episodios = []
        this.plano_aprovado = false
        this.erro = mensagem_de(e)
      } finally {
        if (this.id === id) this.carregando = false
      }
    },
    // Ao ver um job do projeto atual virar `concluido`, recarrega o estado de mídia.
    ligar_fila(): void {
      desligar_observador?.()
      desligar_observador = useFilaStore().observar((job, anterior) => {
        if (!this.id || !job.referencia?.includes(`:${this.id}:`)) return
        // episodios-e-documento · Episódio do enredo concluído traz cenas novas; com erro, a
        // etapa Roteiro muda. Nos dois casos recarrega projeto, cenas e etapas.
        if (job.referencia.startsWith(`enredo:${this.id}:ep_`)) {
          if ((job.status === 'concluido' || job.status === 'erro') && anterior !== job.status) void this.recarregar()
          return
        }
        if (job.status !== 'concluido' || anterior === 'concluido') return
        void this.recarregar_midia()
      })
    },
    // Estado de mídia de render e voz, mais as etapas (que dependem dos arquivos).
    async recarregar_midia(): Promise<void> {
      const id = this.id
      if (!id) return
      const [render, voz] = await Promise.allSettled([obter_estado_render(id), obter_estado_voz(id)])
      if (this.id !== id) return
      if (render.status === 'fulfilled') this.estado_render = render.value
      if (voz.status === 'fulfilled') this.estado_voz = voz.value
      await this.recarregar_pipeline()
    },
    async recarregar(): Promise<void> {
      if (this.id) await this.carregar(this.id)
    },
    // Personagens e etapas (a etapa Personagens depende da contagem): após criar ou editar.
    async recarregar_personagens(): Promise<void> {
      const id = this.id
      if (!id) return
      const personagens = await listar_personagens(id)
      if (this.id !== id) return
      this.fichas = personagens
      this.personagens = personagens.filter(so_personagem)
      await this.recarregar_pipeline()
    },
    // Só o estado das etapas (barato): usado após sintetizar voz, renderizar etc.
    async recarregar_pipeline(): Promise<void> {
      if (!this.id) return
      try {
        this.etapas = (await obter_pipeline(this.id)).etapas
      } catch {
        // mantém as etapas anteriores; o próximo carregar corrige
      }
    },
  },
})
