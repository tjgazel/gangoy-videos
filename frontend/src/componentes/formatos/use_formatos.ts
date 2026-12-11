// formatos · 5.3 · Estado da tela Formatos: lista, formato aberto, rascunho "do zero" e acompanhamento do job de geração.
// O job vem do store da fila (SSE): ao concluir, recarrega a lista e abre o formato novo.
import { useEffect, useRef, useState } from 'react'
import type { Formato, PedidoCriarFormato } from '@compartilhado/contratos/formato'
import {
  apagar_formato,
  atualizar_formato,
  criar_formato,
  duplicar_formato,
  gerar_formato_de_referencias,
  listar_formatos,
} from '@/api'
import { use_carregar } from '@/hooks/use_carregar'
import { useFilaStore, type JobFila } from '@/stores/fila'

export const ID_RASCUNHO = '__novo__'
const ID_FICCAO = 'pronto:ficcao'

export interface ErroTela { mensagem: string; sugestao?: string }
const erro_de = (e: unknown): ErroTela => {
  const x = e as { message?: string; sugestao?: string }
  return { mensagem: x?.message || 'Algo deu errado.', sugestao: x?.sugestao }
}

export function use_formatos() {
  const carga = use_carregar(() => listar_formatos(), [])
  const [aberto_id, set_aberto_id] = useState<string | null>(null)
  const [erro, set_erro] = useState<ErroTela | null>(null)
  const [job_id, set_job_id] = useState<string | null>(null)
  const ids_antes = useRef<Set<string>>(new Set())
  const formatos = carga.dados ?? []
  const prontos = formatos.filter((f) => f.origem === 'pronto')
  const biblioteca = formatos.filter((f) => f.origem !== 'pronto')
  const job: JobFila | undefined = useFilaStore((s) => s.jobs.find((j) => j.id === job_id))

  // Job terminou: recarrega e abre o formato que não existia antes.
  const status_job = job?.status
  useEffect(() => {
    if (status_job !== 'concluido') return
    void (async () => {
      await carga.recarregar()
      set_job_id(null)
      try {
        const lista = await listar_formatos()
        const novo = lista.find((f) => !ids_antes.current.has(f.id))
        if (novo) set_aberto_id(novo.id)
      } catch (e) {
        set_erro(erro_de(e))
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status_job])

  // Rascunho "do zero": os valores de Ficção (o pronto da lista).
  const base_zero = formatos.find((f) => f.id === ID_FICCAO) ?? prontos[0]

  async function tentar<T>(acao: () => Promise<T>): Promise<T | null> {
    set_erro(null)
    try {
      return await acao()
    } catch (e) {
      set_erro(erro_de(e))
      return null
    }
  }

  async function depois_de(f: Formato | null) {
    if (!f) return
    await carga.recarregar()
    set_aberto_id(f.id)
  }

  return {
    carregando: carga.carregando && carga.dados === null,
    erro_carga: carga.erro ? erro_de(carga.erro) : null,
    erro, fechar_erro: () => set_erro(null),
    formatos, prontos, biblioteca, base_zero,
    aberto_id, abrir: (id: string | null) => { set_erro(null); set_aberto_id(id) },
    job, fechar_job: () => set_job_id(null),
    duplicar: async (id: string) => depois_de(await tentar(() => duplicar_formato(id))),
    criar: async (pedido: PedidoCriarFormato) => depois_de(await tentar(() => criar_formato(pedido))),
    salvar: async (id: string, corpo: Parameters<typeof atualizar_formato>[1]) => depois_de(await tentar(() => atualizar_formato(id, corpo))),
    apagar: async (id: string) => {
      const ok = await tentar(async () => { await apagar_formato(id); return true })
      if (!ok) return
      set_aberto_id(null)
      await carga.recarregar()
    },
    gerar: async (referencias_ids: string[]) => {
      ids_antes.current = new Set(formatos.map((f) => f.id))
      const r = await tentar(() => gerar_formato_de_referencias(referencias_ids))
      if (!r) return
      useFilaStore.getState().aplicar({ id: r.job.id, referencia: r.job.referencia, nome: 'gerar_formato' } as JobFila)
      set_job_id(r.job.id)
    },
  }
}
