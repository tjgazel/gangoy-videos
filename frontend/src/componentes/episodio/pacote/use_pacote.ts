// pacote-publicacao · 6.1 · Estado da seção Pacote do episódio: carrega o pacote, acompanha os jobs `pacote:`, `capa:` e
// `descricao:` do episódio pelo store da fila (SSE) e recarrega quando um deles termina (concluído ou com erro).
import { useEffect, useRef, useState } from 'react'
import type { PedidoAtualizarPacote, RespostaPacote } from '@compartilhado/contratos/pacote'
import type { JobsEnfileirados } from '@/api'
import { aprovar_pacote, gerar_pacote, ler_pacote, pedir_capa, pedir_descricao, salvar_pacote, type ModoCapa } from '@/api_pacote'
import { use_carregar } from '@/hooks/use_carregar'
import { useFilaStore, type JobFila } from '@/stores/fila'

export interface ErroPacote { mensagem: string; sugestao?: string }
const erro_de = (e: unknown): ErroPacote => {
  const x = e as { message?: string; sugestao?: string }
  return { mensagem: x?.message || 'Algo deu errado.', sugestao: x?.sugestao }
}

const ativo = (j?: JobFila): boolean => j?.status === 'pendente' || j?.status === 'executando'
const terminou = (s?: string): boolean => s === 'concluido' || s === 'erro' || s === 'interrompido'

function entrar_na_fila(r: JobsEnfileirados | undefined): void {
  for (const j of r?.jobs ?? []) useFilaStore.getState().aplicar(j as JobFila)
}

/** `ao_mudar`: chamado depois de aprovar (o bloco 1 do roteiro pode ter entrado na fila) e quando um job do pacote termina. */
export function use_pacote(projeto_id: string, numero: number, ao_mudar?: () => void) {
  const carga = use_carregar(() => ler_pacote(projeto_id, numero), [projeto_id, numero])
  const [erro, set_erro] = useState<ErroPacote | null>(null)
  const [ocupado, set_ocupado] = useState(false)
  // Resposta do PUT: vale até a próxima carga, para a tela não esperar outro GET depois de salvar.
  const [salvo, set_salvo] = useState<RespostaPacote | null>(null)
  useEffect(() => set_salvo(null), [carga.dados])
  const sufixo = `${projeto_id}:ep_${numero}`
  // A mesma referência junta vários jobs (ex.: `render_capa` e depois `compor_capa`): vale o mais recente.
  const achar = (prefixo: string) => (s: { jobs: JobFila[] }) => {
    let atual: JobFila | undefined
    for (const j of s.jobs) {
      if (j.referencia === `${prefixo}:${sufixo}` && (!atual || (j.criado_em ?? 0) >= (atual.criado_em ?? 0))) atual = j
    }
    return atual
  }
  const job_pacote = useFilaStore(achar('pacote'))
  const job_capa = useFilaStore(achar('capa'))
  const job_descricao = useFilaStore(achar('descricao'))

  // Status já vistos: o que estava terminado ao abrir a tela não recarrega nada.
  const vistos = useRef<Map<string, string> | null>(null)
  if (vistos.current === null) {
    vistos.current = new Map([job_pacote, job_capa, job_descricao].filter((j): j is JobFila => !!j).map((j) => [j.id, j.status]))
  }
  const ao_mudar_ref = useRef(ao_mudar)
  ao_mudar_ref.current = ao_mudar
  const assinatura = [job_pacote, job_capa, job_descricao].map((j) => (j ? `${j.id}=${j.status}` : '')).join('|')
  useEffect(() => {
    let mudou = false
    for (const j of [job_pacote, job_capa, job_descricao]) {
      if (!j) continue
      const antes = vistos.current!.get(j.id)
      vistos.current!.set(j.id, j.status)
      if (antes !== j.status && terminou(j.status)) mudou = true
    }
    if (!mudou) return
    void carga.recarregar()
    ao_mudar_ref.current?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assinatura])

  async function tentar<T>(acao: () => Promise<T>): Promise<T | null> {
    set_erro(null)
    set_ocupado(true)
    try {
      return await acao()
    } catch (e) {
      set_erro(erro_de(e))
      return null
    } finally {
      set_ocupado(false)
    }
  }

  return {
    dados: salvo ?? (carga.dados as RespostaPacote | null),
    carregando: carga.carregando && carga.dados === null,
    erro_carga: carga.erro ? erro_de(carga.erro) : null,
    erro, fechar_erro: () => set_erro(null), ocupado,
    job_pacote, job_capa, job_descricao,
    pacote_ativo: ativo(job_pacote), capa_ativa: ativo(job_capa), descricao_ativa: ativo(job_descricao),
    recarregar: carga.recarregar,
    salvar: async (campos: PedidoAtualizarPacote) => {
      const r = await tentar(() => salvar_pacote(projeto_id, numero, campos))
      if (r) set_salvo(r)
      return r !== null
    },
    gerar: async (instrucao?: string) => {
      const r = await tentar(() => gerar_pacote(projeto_id, numero, instrucao))
      if (r) entrar_na_fila(r)
      return r !== null
    },
    aprovar: async () => {
      const r = await tentar(() => aprovar_pacote(projeto_id, numero))
      if (!r) return false
      entrar_na_fila(r)
      await carga.recarregar()
      ao_mudar_ref.current?.()
      return true
    },
    capa: async (modo: ModoCapa, nova_versao = false) => {
      const r = await tentar(() => pedir_capa(projeto_id, numero, modo, nova_versao))
      if (r) entrar_na_fila(r)
      return r !== null
    },
    descricao: async () => {
      const r = await tentar(() => pedir_descricao(projeto_id, numero))
      if (r) entrar_na_fila(r)
      return r !== null
    },
  }
}
