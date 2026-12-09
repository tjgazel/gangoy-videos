// F0 · T-10 · Estado da fila (C-9): a lista de jobs carregada na abertura
// (GET /api/jobs) e atualizada ao vivo pela stream SSE (GET /api/eventos).
// Store Zustand 5. A EventSource única e os
// assinantes ficam no módulo, fora do estado reativo e fora dos componentes (D7).
import { create } from 'zustand'
import { cancelar_job, descartar_job, limpar_jobs_concluidos, listar_jobs, retomar_job } from '@/api'
import type { ModeloProgresso } from '@compartilhado/contratos'
import { API_BASE, obter_token } from '@/config'

export interface JobFila {
  id: string
  nome: string
  gpu: string | null
  prioridade: 'interativo' | 'batch'
  status: 'pendente' | 'executando' | 'concluido' | 'erro' | 'interrompido'
  mensagem: string | null
  sugestao: string | null
  // F3 · T-4.2 · Vínculo F3 — ex. `voz:<projeto_id>:cena_<ordem>`;
  // jobs anteriores a colunas de referência têm null.
  referencia: string | null
  // executor-jobs · progresso real (0 a 100), etapa atual e vínculo com o projeto.
  // Opcionais: quadros e fixtures antigos podem não trazê-los.
  progresso?: number
  etapa?: string | null
  projeto_id?: string | null
  cancelado_em?: number | null
  // Tarefa 2.1 · Momento do término (migration 019); opcional como cancelado_em.
  finalizado_em?: number | null
  criado_em?: number
}

export type EstadoConexao = 'conectando' | 'aberta' | 'caiu'
type OuvinteEvento = (dados: unknown) => void
type ObservadorFila = (job: JobFila, anterior: string | null) => void

// Observadores fora do estado reativo; o store notifica a cada evento SSE que chegar.
const observadores = new Set<ObservadorFila>()

// endurecer-app · 4.2 · EventSource não manda header: o token vai na query `t` (D2).
function url_eventos(): string {
  const token = obter_token()
  return token ? `${API_BASE}/api/eventos?t=${encodeURIComponent(token)}` : `${API_BASE}/api/eventos`
}

// D-10 · Única EventSource do app. `ouvintes` guarda os assinantes de cada tipo de evento
// (ex.: 'ferramenta_progresso'); `tipos_ligados` evita registrar duas vezes o mesmo tipo na fonte.
let fonte_atual: EventSource | null = null
// Corrida GET x SSE: `versao_eventos` sobe a cada evento aplicado; `removidos_no_get` guarda os ids tirados por
// jobs_removidos enquanto um GET de carregar() está em voo (a foto antiga não deve trazê-los de volta).
let versao_eventos = 0
let removidos_no_get = new Set<string>()
const ouvintes = new Map<string, Set<OuvinteEvento>>()
const tipos_ligados = new Set<string>()

function despachar(tipo: string, evento: Event): void {
  let dados: unknown
  try {
    dados = JSON.parse((evento as unknown as { data: string }).data)
  } catch {
    return // quadro inválido: ignora, a stream segue
  }
  for (const fn of [...(ouvintes.get(tipo) ?? [])]) {
    try {
      fn(dados)
    } catch {
      /* ouvinte com erro não derruba a fila */
    }
  }
}

function ligar_tipo(tipo: string): void {
  if (!fonte_atual || tipos_ligados.has(tipo)) return
  tipos_ligados.add(tipo)
  fonte_atual.addEventListener(tipo, (evento) => despachar(tipo, evento))
}

// Para os testes (e a troca de sessão): fecha a EventSource e zera assinantes e observadores.
export function fechar_fonte(): void {
  fonte_atual?.close()
  fonte_atual = null
  tipos_ligados.clear()
  ouvintes.clear()
  observadores.clear()
}

export interface FilaState {
  jobs: JobFila[]
  conectou: boolean
  estado_conexao: EstadoConexao
  // imagem-real-por-cena · D12 · Último evento modelo_progresso de cada modelo (por id).
  progresso_modelos: Record<string, ModeloProgresso>
  carregar: () => Promise<void>
  conectar: () => void
  ouvir: (tipo: string, fn: OuvinteEvento) => () => void
  aplicar: (job: JobFila) => string | null
  observar: (fn: ObservadorFila) => () => void
  cancelar: (id: string) => Promise<void>
  retomar: (id: string) => Promise<void>
  descartar: (id: string) => Promise<void>
  limpar_concluidos: () => Promise<number>
}

// Getters como seletores puros: `useFilaStore(ativos)` (devolvem array novo;
// em componentes use `useShallow` ou derive com `useMemo`).
export const ativos = (s: Pick<FilaState, 'jobs'>): JobFila[] => s.jobs.filter((j) => j.status === 'executando')
export const pendentes = (s: Pick<FilaState, 'jobs'>): JobFila[] => s.jobs.filter((j) => j.status === 'pendente')
export const interrompidos = (s: Pick<FilaState, 'jobs'>): JobFila[] =>
  s.jobs.filter((j) => j.status === 'interrompido')
export const com_erro = (s: Pick<FilaState, 'jobs'>): JobFila[] => s.jobs.filter((j) => j.status === 'erro')
export const concluidos = (s: Pick<FilaState, 'jobs'>): JobFila[] => s.jobs.filter((j) => j.status === 'concluido')

export const useFilaStore = create<FilaState>()((set, get) => ({
  jobs: [],
  conectou: false,
  estado_conexao: 'conectando',
  progresso_modelos: {},

  // Carrega a fila na abertura. API fora do ar: fila vazia, a barra segue
  // ativa (C-9 trata a UI como sempre presente).
  carregar(): Promise<void> {
    const versao = versao_eventos
    removidos_no_get = new Set()
    return listar_jobs()
      .then((foto) => {
        // Nenhum evento chegou durante o GET: a foto é a verdade. Senão ela pode estar mais velha que o SSE:
        // mescla por id mantendo o job da store (mais novo), acrescenta os que só a foto tem e respeita as remoções.
        if (versao === versao_eventos) {
          set({ jobs: foto.map((j) => ({ ...j })) })
          return
        }
        const atuais = new Map(get().jobs.map((j) => [j.id, j]))
        const ids_foto = new Set(foto.map((j) => j.id))
        const mesclados = foto
          .filter((j) => atuais.has(j.id) || !removidos_no_get.has(j.id))
          .map((j) => atuais.get(j.id) ?? { ...j })
        set({ jobs: [...mesclados, ...get().jobs.filter((j) => !ids_foto.has(j.id))] })
      })
      .catch(() => {
        /* silencioso: o usuário ainda vê a barra, só sem jobs */
      })
  },

  // Abre a conexão SSE (única do app); o EventSource reconecta sozinho em queda.
  // Atribui o job e notifica os observadores (barra/toast) com o status
  // anterior — só assim a UI detecta transição de verdade. Ao reabrir depois de
  // uma queda, recarrega a fila (os eventos perdidos não voltam).
  conectar(): void {
    if (get().conectou) return
    set({ conectou: true, estado_conexao: 'conectando' })
    const fonte = new EventSource(url_eventos())
    fonte_atual = fonte
    tipos_ligados.clear()
    let caiu = false
    tipos_ligados.add('job_atualizado')
    fonte.addEventListener('job_atualizado', (evento) => {
      let job: JobFila
      try {
        job = (JSON.parse((evento as unknown as { data: string }).data) as { job: JobFila }).job
      } catch {
        return // quadro inválido: ignora, a stream segue
      }
      const anterior = get().aplicar(job)
      for (const fn of [...observadores]) {
        try {
          fn(job, anterior)
        } catch {
          /* observador com erro não derruba a fila */
        }
      }
    })
    get().ouvir('modelo_progresso', (dados) => {
      const p = dados as ModeloProgresso
      if (p && typeof p.id === 'string') {
        set((s) => ({ progresso_modelos: { ...s.progresso_modelos, [p.id]: { ...p } } }))
      }
    })
    // Tarefa 2.1 · Jobs descartados ou limpos pela API: tira os ids da lista (D3).
    get().ouvir('jobs_removidos', (dados) => {
      const ids = (dados as { ids?: unknown } | null)?.ids
      if (!Array.isArray(ids)) return
      versao_eventos++
      for (const id of ids) removidos_no_get.add(String(id))
      set((s) => ({ jobs: s.jobs.filter((j) => !ids.includes(j.id)) }))
    })
    for (const tipo of ouvintes.keys()) ligar_tipo(tipo)
    fonte.onopen = () => {
      set({ estado_conexao: 'aberta' })
      if (caiu) {
        caiu = false
        void get().carregar()
      }
    }
    fonte.onerror = () => {
      caiu = true
      set({ estado_conexao: 'caiu' })
    }
  },

  // Assina um tipo de evento da stream (ex.: 'ferramenta_progresso'); devolve a desinscrição.
  // Vale também antes de `conectar`: o tipo é ligado à fonte quando ela abre.
  ouvir(tipo: string, fn: OuvinteEvento): () => void {
    let conjunto = ouvintes.get(tipo)
    if (!conjunto) {
      conjunto = new Set()
      ouvintes.set(tipo, conjunto)
    }
    conjunto.add(fn)
    ligar_tipo(tipo)
    return () => {
      conjunto.delete(fn)
    }
  },

  // Mescla (ou insere) o job; devolve o status anterior (null, se ele era novo).
  aplicar(job: JobFila): string | null {
    const jobs = get().jobs
    const posicao = jobs.findIndex((j) => j.id === job.id)
    const anterior = posicao === -1 ? null : jobs[posicao].status
    versao_eventos++
    // A resposta 202 de quem enfileira traz só id e referência: o job entra como pendente até o SSE.
    if (posicao === -1) set({ jobs: [...jobs, { ...job, status: job.status ?? 'pendente' }] })
    else {
      // Mescla sobre o existente sem sobrescrever com undefined (a resposta 202 não traz status nem nome).
      const definidos = Object.fromEntries(Object.entries(job).filter(([, v]) => v !== undefined))
      set({ jobs: jobs.map((j, i) => (i === posicao ? { ...j, ...definidos } : j)) })
    }
    return anterior
  },

  // Observa eventos da fila (toast da barra); devolve a desinscrição.
  observar(fn: ObservadorFila): () => void {
    observadores.add(fn)
    return () => {
      observadores.delete(fn)
    }
  },

  // Cancela job pendente ou em execução; o job devolvido substitui o da lista.
  // A mensagem em pt-BR da API (409) chega ao caller.
  async cancelar(id: string): Promise<void> {
    const job = await cancelar_job(id)
    get().aplicar(job)
  },

  // C-9 (painel, ação): retomar um job interrompido. A API responde 409
  // nos demais estados; o erro chega ao caller (a barra avisa em pt-BR).
  retomar(id: string): Promise<void> {
    return retomar_job(id)
      .then((job) => {
        get().aplicar(job)
      })
      .catch(() => {
        throw new Error('Não foi possível retomar o job.')
      })
  },

  // Tarefa 2.1 · Descarta um job que não está em execução; a remoção da lista chega pelo SSE.
  descartar(id: string): Promise<void> {
    return descartar_job(id)
  },

  // Tarefa 2.1 · Apaga os concluídos e devolve quantos saíram; os ids saem pelo SSE.
  async limpar_concluidos(): Promise<number> {
    const { removidos } = await limpar_jobs_concluidos()
    return removidos
  },
}))

// Estado inicial (dados e ações) para `setState(estado_inicial_fila, true)` nos testes.
// Zera nos testes com `useXStore.setState(estado_inicial_fila)` (sem `replace`, para manter as ações).
export const estado_inicial_fila: FilaState = useFilaStore.getInitialState()

// Zera o store e a EventSource (testes e troca de sessão).
export function reiniciar_fila(): void {
  fechar_fonte()
  useFilaStore.setState(estado_inicial_fila, true)
}
