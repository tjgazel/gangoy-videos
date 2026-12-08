// F0 · T-10 · Estado da fila (C-9): a lista de jobs carregada na abertura
// (GET /api/jobs) e atualizada ao vivo pela stream SSE (GET /api/eventos).
// A barra global, o painel Fila e os toasts consomem este store.
import { defineStore } from 'pinia'
import { cancelar_job, descartar_job, limpar_jobs_concluidos, listar_jobs, retomar_job } from '../api'
import type { ModeloProgresso } from '@compartilhado/contratos'
import { API_BASE, obter_token } from '../config'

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
// Observadores fora do estado reativo (funções não devem ser reativas);
// o store notifica a cada evento SSE que chegar.
const observadores = new Set<ObservadorFila>()
// endurecer-app · 4.2 · EventSource não manda header: o token vai na query `t` (D2).
function url_eventos(): string {
  const token = obter_token()
  return token ? `${API_BASE}/api/eventos?t=${encodeURIComponent(token)}` : `${API_BASE}/api/eventos`
}

// D-10 · Única EventSource do app. `ouvintes` guarda os assinantes de cada tipo de evento
// (ex.: 'ferramenta_progresso'); `tipos_ligados` evita registrar duas vezes o mesmo tipo na fonte.
let fonte_atual: EventSource | null = null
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

export const useFilaStore = defineStore('fila', {
  state: () => ({
    jobs: [] as JobFila[],
    conectou: false,
    estado_conexao: 'conectando' as EstadoConexao,
    // imagem-real-por-cena · D12 · Último evento modelo_progresso de cada modelo (por id).
    progresso_modelos: {} as Record<string, ModeloProgresso>,
  }),
  getters: {
    ativos: (state) => state.jobs.filter((j) => j.status === 'executando'),
    pendentes: (state) => state.jobs.filter((j) => j.status === 'pendente'),
    interrompidos: (state) => state.jobs.filter((j) => j.status === 'interrompido'),
    com_erro: (state) => state.jobs.filter((j) => j.status === 'erro'),
    concluidos: (state) => state.jobs.filter((j) => j.status === 'concluido'),
  },
  actions: {
    // Carrega a fila na abertura. API fora do ar: fila vazia, a barra segue
    // ativa (C-9 trata a UI como sempre presente).
    carregar(): Promise<void> {
      return listar_jobs()
        .then((jobs) => {
          this.jobs = jobs.map((j) => ({ ...j }))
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
      if (this.conectou) return
      this.conectou = true
      this.estado_conexao = 'conectando'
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
        const anterior = this.aplicar(job)
        for (const fn of [...observadores]) {
          try {
            fn(job, anterior)
          } catch {
            /* observador com erro não derruba a fila */
          }
        }
      })
      this.ouvir('modelo_progresso', (dados) => {
        const p = dados as ModeloProgresso
        if (p && typeof p.id === 'string') this.progresso_modelos[p.id] = { ...p }
      })
      // Tarefa 2.1 · Jobs descartados ou limpos pela API: tira os ids da lista (D3).
      this.ouvir('jobs_removidos', (dados) => {
        const ids = (dados as { ids?: unknown } | null)?.ids
        if (!Array.isArray(ids)) return
        this.jobs = this.jobs.filter((j) => !ids.includes(j.id))
      })
      for (const tipo of ouvintes.keys()) ligar_tipo(tipo)
      fonte.onopen = () => {
        this.estado_conexao = 'aberta'
        if (caiu) {
          caiu = false
          void this.carregar()
        }
      }
      fonte.onerror = () => {
        caiu = true
        this.estado_conexao = 'caiu'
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
    // Substitui (ou insere) o job; devolve o status anterior (null, se
    // ele era novo).
    aplicar(job: JobFila): string | null {
      const posicao = this.jobs.findIndex((j) => j.id === job.id)
      const anterior = posicao === -1 ? null : this.jobs[posicao].status
      // A resposta 202 de quem enfileira traz só id e referência: o job entra como pendente até o SSE.
      if (posicao === -1) this.jobs.push({ ...job, status: job.status ?? 'pendente' })
      else this.jobs.splice(posicao, 1, { ...job })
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
      this.aplicar(job)
    },
    // C-9 (painel, ação): retomar um job interrompido. A API responde 409
    // nos demais estados; o erro chega ao caller (a barra avisa em pt-BR).
    retomar(id: string): Promise<void> {
      return retomar_job(id)
        .then((job) => {
          this.aplicar(job)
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
  },
})
