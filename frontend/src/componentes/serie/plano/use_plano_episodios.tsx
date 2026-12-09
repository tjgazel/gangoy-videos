// Plano da história na aba: lista de episódios (recarrega a cada mudança nos jobs `enredo:<id>:*`),
// salvar, aprovar (e ir para os episódios), replanejar e aviso ao sair com edições não salvas.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useBlocker, useNavigate } from 'react-router'
import { aprovar_plano, listar_episodios, replanejar_plano, salvar_plano } from '@/api'
import type { EpisodioApi, PlanoEdicao } from '@/api'
import { use_confirmar } from '@/hooks/use_confirmar'
import { use_jobs_de } from '@/hooks/use_jobs_de'
import { useProjetoAtualStore } from '@/stores/projeto_atual'
import type { PlanoRoteiroRef } from '../plano_roteiro'
import type { ErroEnvio } from './use_erro_envio'

interface Opcoes {
  projeto_id: string | null
  gerando: boolean
  erro: ErroEnvio
  enfileirar: (acao: () => Promise<unknown>, padrao: string) => Promise<void>
}

export function use_plano_episodios({ projeto_id, gerando, erro, enfileirar }: Opcoes) {
  const navigate = useNavigate()
  const recarregar_projeto = useProjetoAtualStore((s) => s.recarregar)
  const jobs_enredo = use_jobs_de({ projeto_id: projeto_id ?? undefined, tipo: 'enredo' })
  const plano_ref = useRef<PlanoRoteiroRef | null>(null)
  const aprovado_navegando = useRef(false) // navegação da própria aprovação não pede confirmação
  const [episodios, set_episodios] = useState<EpisodioApi[]>([])
  const [aprovado, set_aprovado] = useState(false)
  const [plano_alterado, set_plano_alterado] = useState(false)
  const [salvando, set_salvando] = useState(false)
  const [aprovando, set_aprovando] = useState(false)
  const { confirmar, dialogo: dialogo_sair } = use_confirmar()

  const mostrar_episodios = episodios.length > 1 || episodios.some((e) => e.titulo.trim() !== '')
  const com_documento = episodios.some((e) => !!e.paginas)
  const enredo_ativo = jobs_enredo.some((j) => j.status === 'pendente' || j.status === 'executando')
  const com_cenas = episodios.filter((e) => e.cenas > 0)
  const pode_replanejar =
    aprovado && !com_documento && com_cenas.length > 0 && com_cenas.every((e) => e.concluido) && !enredo_ativo && !gerando

  const carregar = useCallback(async (): Promise<void> => {
    if (!projeto_id) return
    try {
      const r = await listar_episodios(projeto_id)
      if (useProjetoAtualStore.getState().projeto?.id === projeto_id) {
        set_episodios(r.episodios)
        set_aprovado(Boolean(r.plano_aprovado))
      }
    } catch {
      // sem lista: a tela segue sem o plano
    }
  }, [projeto_id])

  // A lista acompanha os jobs `enredo:<id>:*` (qualquer mudança de status recarrega, inclusive ao montar).
  const assinatura_jobs = jobs_enredo.map((j) => `${j.id}=${j.status}`).join('|')
  useEffect(() => {
    void carregar()
  }, [carregar, assinatura_jobs])

  const tem_edicoes = (): boolean => plano_alterado || plano_ref.current?.tem_alteracoes() === true

  async function salvar_e_atualizar(plano: PlanoEdicao): Promise<boolean> {
    if (!projeto_id) return false
    erro.limpar()
    set_salvando(true)
    try {
      const r = await salvar_plano(projeto_id, plano)
      set_episodios(r.episodios)
      set_aprovado(Boolean(r.plano_aprovado))
      await recarregar_projeto()
      return true
    } catch (e: unknown) {
      erro.registrar(e, 'Falha ao salvar o plano.')
      return false
    } finally {
      set_salvando(false)
    }
  }

  // Aprova o plano (salvando antes as edições pendentes) e segue para os episódios.
  async function aprovar(): Promise<void> {
    if (!projeto_id) return
    erro.limpar()
    set_aprovando(true)
    try {
      if (tem_edicoes()) {
        const plano = plano_ref.current?.obter_plano() ?? null
        if (!plano) {
          erro.definir({ mensagem: 'Não foi possível salvar as edições do plano.', sugestao: 'Preencha título, resumo e momentos de cada episódio.' })
          return
        }
        if (!(await salvar_e_atualizar(plano))) return
      }
      await aprovar_plano(projeto_id)
      set_plano_alterado(false)
      aprovado_navegando.current = true
      await navigate(`/projetos/${projeto_id}/episodios`)
    } catch (e: unknown) {
      erro.registrar(e, 'Falha ao aprovar o plano.')
    } finally {
      set_aprovando(false)
    }
  }

  const replanejar = (instrucao_ia: string | undefined): Promise<void> =>
    enfileirar(async () => {
      if (projeto_id) await replanejar_plano(projeto_id, instrucao_ia)
    }, 'Falha ao replanejar os próximos episódios.')

  // Aviso ao sair com edições não salvas: troca de rota (diálogo) e fechar/recarregar a aba.
  const bloqueio = useBlocker(() => !aprovado_navegando.current && tem_edicoes())
  useEffect(() => {
    if (bloqueio.state !== 'blocked') return
    void confirmar({
      titulo: 'Edições não salvas',
      descricao: 'Há edições não salvas no plano. Sair sem salvar?',
      texto_confirmar: 'Sair sem salvar',
      destrutivo: true,
      texto_cancelar: 'Ficar',
      testid_cancelar: 'ficar',
      testid_confirmar: 'sair-sem-salvar',
    }).then((sair) => (sair ? bloqueio.proceed() : bloqueio.reset()))
  }, [bloqueio.state, confirmar])
  useEffect(() => {
    const antes = (ev: BeforeUnloadEvent): void => {
      if (tem_edicoes()) ev.preventDefault()
    }
    window.addEventListener('beforeunload', antes)
    return () => window.removeEventListener('beforeunload', antes)
  })

  return {
    episodios, aprovado, com_documento, mostrar_episodios, pode_replanejar, salvando, aprovando,
    plano_ref, dialogo_sair, set_plano_alterado, salvar: (p: PlanoEdicao) => void salvar_e_atualizar(p), aprovar, replanejar,
  }
}
