// Projeto aberto no layout de etapas: projeto, cenas, personagens e o estado de cada etapa.
// O `layout_projeto` chama `carregar(id)`; as etapas chamam `recarregar_pipeline()` após ações.
// Store Zustand 5.
import { create } from 'zustand'
import type { Etapa, IdEtapa } from '@compartilhado/contratos'
import {
  listar_cenas,
  listar_episodios,
  listar_personagens,
  obter_estado_render,
  obter_estado_voz,
  obter_pipeline,
  obter_projeto,
} from '@/api'
import type { Cena, EpisodioApi, EstadoRender, EstadoVoz, Personagem, Projeto } from '@/api'
import { useFilaStore, type JobFila } from '@/stores/fila'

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

export interface ProjetoAtualState {
  id: string | null
  projeto: Projeto | null
  cenas: Cena[]
  // Todas as fichas (personagem, objeto, cenário); `personagens` guarda só as de tipo personagem.
  fichas: Personagem[]
  personagens: Personagem[]
  // Episódios do plano e se o plano foi aprovado (a falha da listagem não derruba o carregamento).
  episodios: EpisodioApi[]
  plano_aprovado: boolean
  etapas: Etapa[]
  carregando: boolean
  erro: string | null
  // Estado de mídia (arquivos presentes) das etapas Render e Voz; recarregado quando um job
  // do projeto conclui, no lugar do antigo polling de 5 s.
  estado_render: EstadoRender | null
  estado_voz: EstadoVoz | null
  carregar: (id: string) => Promise<void>
  ligar_fila: () => void
  recarregar_midia: () => Promise<void>
  recarregar: () => Promise<void>
  recarregar_personagens: () => Promise<void>
  recarregar_pipeline: () => Promise<void>
}

type Base = Pick<ProjetoAtualState, 'id'>
type ComRender = Pick<ProjetoAtualState, 'estado_render'>
// Em componentes, passe `jobs` de `useFilaStore((s) => s.jobs)` para a seleção reagir à fila;
// sem ele, lê a fila no momento da chamada.
type Jobs = JobFila[]

// Getters como seletores puros (recebem o estado; devolvem objeto novo, então em
// componentes combine com `useMemo` ou `useShallow`).

// Por ordem da cena: o último job de imagem, vídeo e voz cuja referência é
// `<tipo>:<projeto_id>:cena_<ordem>`. Jobs de outros projetos são ignorados.
export function cenas_jobs(state: Base, jobs: Jobs = useFilaStore.getState().jobs): Record<number, JobsDaCena> {
  const resultado: Record<number, JobsDaCena> = {}
  if (!state.id) return resultado
  for (const job of jobs) {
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
}

// voz-exclusiva-personagem · 5.1 · Nomes dos personagens sem voz no modo "personagens" (vazio no
// narrado). Mesma regra de `pendencias_voz` do backend; reage na hora à edição dos personagens.
export function personagens_sem_voz(state: Pick<ProjetoAtualState, 'projeto' | 'personagens'>): string[] {
  if (state.projeto?.modo_voz !== 'personagens') return []
  return state.personagens.filter((p) => !p.voz?.trim()).map((p) => p.nome)
}

// D10 · Imagem da cena: presença e versão (`mtimeMs`) para a URL da prévia. Sem estado, ausente.
export function imagem_cena(state: ComRender): (ordem: number) => { presente: boolean; atualizado_em: number | null } {
  return (ordem: number) => {
    const c = state.estado_render?.cenas.find((x) => x.ordem === ordem)
    return { presente: c?.imagem ?? false, atualizado_em: c?.imagem_atualizada_em ?? null }
  }
}

// video-ken-burns · Vídeo da cena: presença e versão (`?v=` de `video_url`) para a prévia.
export function video_cena(state: ComRender): (ordem: number) => { presente: boolean; atualizado_em: number | null } {
  return (ordem: number) => {
    const c = state.estado_render?.cenas.find((x) => x.ordem === ordem)
    const v = Number(c?.video_url?.split('?v=')[1])
    return { presente: !!c?.video_url, atualizado_em: Number.isFinite(v) ? v : null }
  }
}

function ultimo_job(id: string | null, ref: (id: string) => string, jobs: Jobs): JobFila | undefined {
  if (!id) return undefined
  const alvo = ref(id)
  let achado: JobFila | undefined
  for (const job of jobs) {
    if (job.referencia === alvo) achado = mais_recente(achado, job)
  }
  return achado
}

// projetos-e-cast · Último job da geração do enredo (`enredo:<id>:final`).
export const job_enredo = (state: Base, jobs: Jobs = useFilaStore.getState().jobs): JobFila | undefined =>
  ultimo_job(state.id, (id) => `enredo:${id}:final`, jobs)

// resumo-fiel-documento · 4.2 · Último job da extração de fatos (`fatos:<id>`).
export const job_fatos = (state: Base, jobs: Jobs = useFilaStore.getState().jobs): JobFila | undefined =>
  ultimo_job(state.id, (id) => `fatos:${id}`, jobs)

// Último job da exportação final (`export:<id>:final`).
export const job_export = (state: Base, jobs: Jobs = useFilaStore.getState().jobs): JobFila | undefined =>
  ultimo_job(state.id, (id) => `export:${id}:final`, jobs)

export const useProjetoAtualStore = create<ProjetoAtualState>()((set, get) => ({
  id: null,
  projeto: null,
  cenas: [],
  fichas: [],
  personagens: [],
  episodios: [],
  plano_aprovado: false,
  etapas: [],
  carregando: false,
  erro: null,
  estado_render: null,
  estado_voz: null,

  async carregar(id: string): Promise<void> {
    // Dado opcional do carregamento: qualquer falha vira null.
    const opcional = async <T,>(f: () => Promise<T>): Promise<T | null> => {
      try {
        return (await f()) ?? null
      } catch {
        return null
      }
    }
    // Trocar de projeto zera o que é opcional no carregamento (listar_episodios pode falhar e deixaria o de A).
    const trocou = get().id !== id
    set({ id })
    get().ligar_fila()
    set({
      carregando: true,
      erro: null,
      ...(trocou ? { episodios: [], plano_aprovado: false, estado_render: null, estado_voz: null } : {}),
    })
    try {
      const [projeto, cenas, personagens, pipeline, lista_episodios, render, voz] = await Promise.all([
        obter_projeto(id),
        listar_cenas(id),
        listar_personagens(id),
        obter_pipeline(id),
        // Opcionais: falha não derruba o carregamento do projeto.
        listar_episodios(id).catch(() => null),
        // O quadro de episódios conta "imagem N/M" e "voz N/M" por estes estados.
        opcional(() => obter_estado_render(id)),
        opcional(() => obter_estado_voz(id)),
      ])
      if (get().id !== id) return // outro projeto foi aberto no meio do caminho
      set({
        projeto,
        cenas: [...cenas].sort((a, b) => a.ordem - b.ordem),
        fichas: personagens,
        personagens: personagens.filter(so_personagem),
        etapas: pipeline.etapas,
      })
      if (lista_episodios) {
        set({ episodios: lista_episodios.episodios, plano_aprovado: lista_episodios.plano_aprovado })
      }
      if (render) set({ estado_render: render })
      if (voz) set({ estado_voz: voz })
    } catch (e) {
      if (get().id !== id) return
      set({
        projeto: null,
        cenas: [],
        fichas: [],
        personagens: [],
        etapas: [],
        episodios: [],
        plano_aprovado: false,
        erro: mensagem_de(e),
      })
    } finally {
      if (get().id === id) set({ carregando: false })
    }
  },

  // Ao ver um job do projeto atual virar `concluido`, recarrega o estado de mídia.
  ligar_fila(): void {
    desligar_observador?.()
    desligar_observador = useFilaStore.getState().observar((job, anterior) => {
      const id = get().id
      if (!id || !job.referencia?.includes(`:${id}:`)) return
      // episodios-e-documento · Episódio do enredo concluído traz cenas novas; com erro, a
      // etapa Roteiro muda. Nos dois casos recarrega projeto, cenas e etapas.
      if (job.referencia.startsWith(`enredo:${id}:ep_`)) {
        if ((job.status === 'concluido' || job.status === 'erro') && anterior !== job.status) {
          void get().recarregar()
        }
        return
      }
      if (job.status !== 'concluido' || anterior === 'concluido') return
      void get().recarregar_midia()
    })
  },

  // Estado de mídia de render e voz, mais as etapas (que dependem dos arquivos).
  async recarregar_midia(): Promise<void> {
    const id = get().id
    if (!id) return
    const [render, voz] = await Promise.allSettled([obter_estado_render(id), obter_estado_voz(id)])
    if (get().id !== id) return
    if (render.status === 'fulfilled') set({ estado_render: render.value })
    if (voz.status === 'fulfilled') set({ estado_voz: voz.value })
    await get().recarregar_pipeline()
  },

  async recarregar(): Promise<void> {
    const id = get().id
    if (id) await get().carregar(id)
  },

  // Personagens e etapas (a etapa Personagens depende da contagem): após criar ou editar.
  async recarregar_personagens(): Promise<void> {
    const id = get().id
    if (!id) return
    const personagens = await listar_personagens(id)
    if (get().id !== id) return
    set({ fichas: personagens, personagens: personagens.filter(so_personagem) })
    await get().recarregar_pipeline()
  },

  // Só o estado das etapas (barato): usado após sintetizar voz, renderizar etc.
  async recarregar_pipeline(): Promise<void> {
    const id = get().id
    if (!id) return
    try {
      set({ etapas: (await obter_pipeline(id)).etapas })
    } catch {
      // mantém as etapas anteriores; o próximo carregar corrige
    }
  },
}))

// Estado inicial (dados e ações) para `setState(estado_inicial_projeto_atual, true)` nos testes.
// Zera nos testes com `useXStore.setState(estado_inicial_projeto)` (sem `replace`, para manter as ações).
export const estado_inicial_projeto_atual: ProjetoAtualState = useProjetoAtualStore.getInitialState()

// Zera o store e solta o observador da fila (testes e troca de sessão).
export function reiniciar_projeto_atual(): void {
  desligar_observador?.()
  desligar_observador = null
  useProjetoAtualStore.setState(estado_inicial_projeto_atual, true)
}
