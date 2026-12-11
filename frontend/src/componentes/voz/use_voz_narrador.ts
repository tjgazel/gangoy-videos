// vozes-das-referencias · 5.1 · Voz do narrador pelas referências: carrega perfis e vozes do canal, pede a voz
// (job `voz_narrador:<projeto_id>`, acompanhado pela fila) e copia a voz de outra série do canal.
// Ao terminar o job (ou copiar), recarrega o projeto, o catálogo de vozes (`on_vozes_alteradas`) e os perfis.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PedidoVozNarrador, RespostaNarradoresReferencias } from '@compartilhado/contratos/narrador'
import { copiar_voz_narrador, obter_narradores_referencias, pedir_voz_narrador } from '@/api'
import { use_jobs_de } from '@/hooks/use_jobs_de'
import { useFilaStore, type JobFila } from '@/stores/fila'
import { useProjetoAtualStore } from '@/stores/projeto_atual'
import { mensagem_de } from './use_desenhar_voz'

export interface VozNarradorOpcoes {
  projeto_id?: string | null
  on_vozes_alteradas?: () => void
  /** Chamado quando o job termina com sucesso ou a voz é copiada (o diálogo se fecha). */
  on_concluido?: () => void
}

const ativo = (j: JobFila | undefined) => j?.status === 'pendente' || j?.status === 'executando'

export function use_voz_narrador(o: VozNarradorOpcoes) {
  const { projeto_id } = o
  const [dados, set_dados] = useState<RespostaNarradoresReferencias | null>(null)
  const [enviando, set_enviando] = useState(false)
  const [erro, set_erro] = useState<string | null>(null)
  const jobs = use_jobs_de({ projeto_id: projeto_id ?? '\0', tipo: 'voz_narrador' })
  const job = jobs[jobs.length - 1]
  const anterior = useRef<JobFila['status'] | undefined>(undefined)
  const cb = useRef(o)
  cb.current = o

  const carregar = useCallback(async () => {
    if (!projeto_id) return
    try {
      const novos = await obter_narradores_referencias(projeto_id)
      set_dados(novos)
    } catch {
      set_dados(null) // sem perfis, o botão simplesmente não aparece
    }
  }, [projeto_id])

  useEffect(() => { void carregar() }, [carregar])

  async function atualizar_tudo(): Promise<void> {
    await useProjetoAtualStore.getState().recarregar()
    cb.current.on_vozes_alteradas?.()
    await carregar()
  }

  useEffect(() => {
    const antes = anterior.current
    anterior.current = job?.status
    if (!job || (antes !== 'pendente' && antes !== 'executando')) return
    if (job.status === 'concluido') {
      void atualizar_tudo().then(() => cb.current.on_concluido?.())
    } else if (job.status === 'erro' || job.status === 'interrompido') {
      set_erro([job.mensagem ?? 'Não foi possível criar a voz do narrador.', job.sugestao].filter(Boolean).join(' '))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.status, job?.id])

  async function gerar(pedido: PedidoVozNarrador): Promise<void> {
    if (!projeto_id || enviando || ativo(job)) return
    set_enviando(true)
    set_erro(null)
    try {
      const { job: novo } = await pedir_voz_narrador(projeto_id, pedido)
      useFilaStore.getState().aplicar(novo as unknown as JobFila)
    } catch (e) {
      set_erro(mensagem_de(e, 'Não foi possível pedir a voz do narrador.'))
    } finally {
      set_enviando(false)
    }
  }

  async function copiar(voz_id: string): Promise<void> {
    if (!projeto_id || enviando) return
    set_enviando(true)
    set_erro(null)
    try {
      await copiar_voz_narrador(projeto_id, { voz_id })
      await atualizar_tudo()
      cb.current.on_concluido?.() // voz copiada: o diálogo se fecha
    } catch (e) {
      set_erro(mensagem_de(e, 'Não foi possível usar a voz nesta série.'))
    } finally {
      set_enviando(false)
    }
  }

  const disponivel = !!dados && (dados.perfis.length > 0 || dados.vozes_do_canal.length > 0)
  return { dados, disponivel, gerando: enviando || ativo(job), erro, gerar, copiar, recarregar: carregar }
}
