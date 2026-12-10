// resumo-fiel-documento · 4.2 · Fatos na aba Plano (modo resumo com documento): extração (job `fatos:<id>`),
// contagem para habilitar "Gerar episódios" e troca de nível.
import { useCallback, useEffect, useRef, useState } from 'react'
import { atualizar_projeto, extrair_fatos, listar_fatos } from '@/api'
import type { NivelResumo, RespostaFatos } from '@/api'
import { useFilaStore } from '@/stores/fila'
import { job_fatos, useProjetoAtualStore } from '@/stores/projeto_atual'
import { corpo_projeto } from '@/corpo_projeto'
import type { ListaFatosRef } from '../lista_fatos'
import { SUGESTAO_PADRAO, type ErroEnvio, type ErroGeracao } from './use_erro_envio'

export function use_fatos_plano(projeto_id: string | null, gerando: boolean, erro: ErroEnvio) {
  const projeto = useProjetoAtualStore((s) => s.projeto)
  const jobs = useFilaStore((s) => s.jobs)
  const cancelar_job = useFilaStore((s) => s.cancelar)
  const lista_ref = useRef<ListaFatosRef | null>(null)
  const [fatos, set_fatos] = useState<RespostaFatos | null>(null)
  const [enviando, set_enviando] = useState(false)

  const modo_resumo = !!projeto?.documento_nome && projeto?.modo_documento === 'resumo'
  const job = job_fatos({ id: projeto_id }, jobs)
  const extraindo = enviando || job?.status === 'pendente' || job?.status === 'executando'
  const tem_fatos = (fatos?.fatos.length ?? 0) > 0
  const pode_gerar_episodios = (fatos?.estimativa.fatos ?? 0) >= 1 && !gerando && !extraindo
  const erro_job: ErroGeracao | null =
    job?.status === 'erro'
      ? { mensagem: job.mensagem ?? 'Falha ao extrair os fatos do documento.', sugestao: job.sugestao ?? SUGESTAO_PADRAO }
      : null

  const carregar = useCallback(async (): Promise<void> => {
    if (!projeto_id || !modo_resumo) return
    try {
      const r = await listar_fatos(projeto_id)
      set_fatos(r)
    } catch {
      // sem fatos: a tela oferece extrair
    }
  }, [projeto_id, modo_resumo])

  // Carrega ao montar e quando o modo resumo liga.
  useEffect(() => {
    void carregar()
  }, [carregar])

  // Extração concluída: recarrega a contagem e a lista.
  const status_anterior = useRef(job?.status)
  useEffect(() => {
    const anterior = status_anterior.current
    status_anterior.current = job?.status
    if (job?.status !== 'concluido' || anterior === 'concluido') return
    void (async () => {
      await carregar()
      await lista_ref.current?.recarregar()
    })()
  }, [job?.status, carregar])

  async function extrair(): Promise<void> {
    if (!projeto_id) return
    erro.limpar()
    set_enviando(true)
    try {
      await extrair_fatos(projeto_id)
    } catch (e: unknown) {
      erro.registrar(e, 'Falha ao extrair os fatos do documento.')
    } finally {
      set_enviando(false)
    }
  }

  function cancelar_extracao(): void {
    if (!job) return
    cancelar_job(job.id).catch((e: unknown) => erro.registrar_simples(e, 'Não foi possível cancelar a extração.'))
  }

  // Trocar o nível salva `nivel_resumo` (o servidor remarca os fatos) e recarrega a lista.
  async function trocar_nivel(nivel: NivelResumo): Promise<void> {
    if (!projeto_id || !projeto) return
    erro.limpar()
    try {
      await atualizar_projeto(projeto_id, corpo_projeto(projeto, { nivel_resumo: nivel }))
      await useProjetoAtualStore.getState().recarregar()
      await Promise.all([carregar(), lista_ref.current?.recarregar()])
    } catch (e: unknown) {
      erro.registrar(e, 'Falha ao trocar o nível do resumo.')
    }
  }

  return { modo_resumo, job, extraindo, tem_fatos, pode_gerar_episodios, erro_job, lista_ref, set_fatos, extrair, cancelar_extracao, trocar_nivel }
}
