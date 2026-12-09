// Estado e ações do diálogo "Pedir à IA": alvo, instrução, job na fila, sugestão guardada e as chamadas à API.
import { useEffect, useRef, useState } from 'react'
import {
  atualizar_personagem, descartar_sugestao, editar_cena, obter_sugestao, renderizar_cena, reescrever_cena,
  type AlvoReescrita, type SugestaoCena,
} from '@/api'
import { useFilaStore } from '@/stores/fila'

export interface ErroPedido {
  mensagem: string
  sugestao: string | null
}

function erro_de(e: unknown, padrao: string): ErroPedido {
  const dica = (e as { sugestao?: string } | null)?.sugestao
  return { mensagem: e instanceof Error ? e.message : padrao, sugestao: dica ?? null }
}

export interface UsePedirIaOpcoes {
  projeto_id: string
  ordem: number | null
  on_fechar: () => void
  on_aplicado: () => void
}

export function use_pedir_ia({ projeto_id, ordem, on_fechar, on_aplicado }: UsePedirIaOpcoes) {
  const [alvo, setAlvo] = useState<AlvoReescrita>('fala')
  const [instrucao, setInstrucao] = useState('')
  const [job_id, setJobId] = useState<string | null>(null)
  const [referencia, setReferencia] = useState<string | null>(null)
  const [sugestao, setSugestao] = useState<SugestaoCena | null>(null)
  const [corrigir_ficha, setCorrigirFicha] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<ErroPedido | null>(null)

  // Com `job_id`, só vale o job de mesmo id (a referência se repete a cada pedido e casaria o antigo concluído);
  // a referência é só o fallback sem id, e então pega o job mais recente.
  const job = useFilaStore((s) => {
    if (job_id !== null) return s.jobs.find((j) => j.id === job_id)
    if (referencia === null) return undefined
    for (let i = s.jobs.length - 1; i >= 0; i--) if (s.jobs[i].referencia === referencia) return s.jobs[i]
    return undefined
  })
  const aguardando = job_id !== null && (!job || job.status === 'pendente' || job.status === 'executando')
  // Ordem e alvo atuais, para descartar respostas que chegam depois de o usuário trocar de cena ou de alvo.
  const atual = useRef({ ordem, alvo })
  atual.current = { ordem, alvo }

  async function carregar_sugestao(): Promise<void> {
    if (ordem === null) return
    const { ordem: o, alvo: a } = atual.current
    try {
      const s = await obter_sugestao(projeto_id, o as number, a)
      if (o !== atual.current.ordem || a !== atual.current.alvo) return
      setSugestao(s)
      setCorrigirFicha(false)
    } catch (e) {
      setErro(erro_de(e, 'Falha ao carregar a sugestão.'))
    }
  }

  // Ao abrir (ordem não nula): volta ao começo, com a fala selecionada.
  useEffect(() => {
    if (ordem === null) return
    setInstrucao('')
    setJobId(null)
    setReferencia(null)
    setSugestao(null)
    setCorrigirFicha(false)
    setErro(null)
    setAlvo('fala')
  }, [ordem])

  // Ao abrir e ao trocar o alvo, mostra a sugestão já guardada, se houver.
  useEffect(() => {
    if (ordem === null) return
    setJobId(null)
    setReferencia(null)
    setSugestao(null)
    setErro(null)
    void carregar_sugestao()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordem, alvo, projeto_id])

  // Acompanha o job pelo status na fila.
  const status = job?.status
  useEffect(() => {
    if (!job_id && !referencia) return
    if (status === 'concluido') void carregar_sugestao()
    else if (status === 'erro' || status === 'interrompido') {
      setErro({ mensagem: job?.mensagem ?? 'A IA não conseguiu reescrever.', sugestao: job?.sugestao ?? null })
      setJobId(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  async function pedir(): Promise<void> {
    if (ordem === null || !instrucao.trim()) return
    setErro(null)
    setOcupado(true)
    try {
      const { jobs } = await reescrever_cena(projeto_id, ordem, alvo, instrucao.trim())
      setJobId(jobs[0]?.id ?? null)
      setReferencia(jobs[0]?.referencia ?? null)
    } catch (e) {
      setErro(erro_de(e, 'Falha ao pedir à IA.'))
    } finally {
      setOcupado(false)
    }
  }

  async function usar(): Promise<void> {
    const s = sugestao
    if (ordem === null || !s) return
    setErro(null)
    setOcupado(true)
    try {
      if (s.alvo === 'fala') {
        await editar_cena(projeto_id, ordem, { texto_fala: s.texto_fala })
      } else {
        await editar_cena(projeto_id, ordem, {
          prompt_visual: s.prompt_visual,
          ...(s.prompt_visual_pt ? { prompt_visual_pt: s.prompt_visual_pt } : {}),
        })
        if (s.ficha && corrigir_ficha) {
          await atualizar_personagem(s.ficha.personagem_id, {
            descricao_visual: s.ficha.descricao_visual,
            ...(s.ficha.descricao_visual_en ? { descricao_visual_en: s.ficha.descricao_visual_en } : {}),
          })
        }
        await renderizar_cena(projeto_id, ordem)
      }
      await descartar_sugestao(projeto_id, ordem, s.alvo)
      on_aplicado()
      on_fechar()
    } catch (e) {
      setErro(erro_de(e, 'Falha ao aplicar a sugestão.'))
    } finally {
      setOcupado(false)
    }
  }

  async function descartar(): Promise<void> {
    if (ordem === null || !sugestao) return
    setOcupado(true)
    try {
      await descartar_sugestao(projeto_id, ordem, sugestao.alvo)
      setSugestao(null)
      setCorrigirFicha(false)
      setInstrucao('')
    } catch (e) {
      setErro(erro_de(e, 'Falha ao descartar a sugestão.'))
    } finally {
      setOcupado(false)
    }
  }

  return {
    alvo, set_alvo: setAlvo, instrucao, set_instrucao: setInstrucao, sugestao, corrigir_ficha, set_corrigir_ficha: setCorrigirFicha,
    ocupado, erro, aguardando, pedir, usar, descartar,
  }
}
