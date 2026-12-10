// Estado da linha do tempo do episódio no Estúdio: carrega (GET), monta (POST) e ajusta cortes (PATCH).
// Sem linha montada, `dados` é null; as pendências de uma montagem recusada (422) ficam em `pendencias_montagem`.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useFilaStore, type JobFila } from '@/stores/fila'
import {
  ajustar_linha_do_tempo, montar_linha_do_tempo, obter_linha_do_tempo, transcrever_falas,
  type PatchLinhaDoTempo, type RespostaLinhaDoTempo,
} from '@/api_linha_do_tempo'
import type { PendenciaLinhaDoTempo } from '@compartilhado/contratos/linha_do_tempo'

export interface ErroLinhaDoTempo {
  mensagem: string
  sugestao: string | null
}

// Pendência de voz já conhecida no cliente (mesma redação do servidor); `cena_id` fica vazio.
export function pendencias_de_voz(ordens_sem_voz: number[]): PendenciaLinhaDoTempo[] {
  return ordens_sem_voz.map((numero) => ({ cena_id: '', numero, motivo: `Cena ${numero}: falta a voz (gere o áudio da fala).` }))
}

// Referências dos jobs que mudam a mídia ou os tempos da linha: `voz:<projeto>:cena_N`, `imagem:`, `video:`, `palavras:`, `enredo:`.
const REFERENCIA_MIDIA = /^(voz|imagem|video|palavras|enredo):/

function como_erro(e: unknown, padrao: string): ErroLinhaDoTempo {
  const sugestao = (e as { sugestao?: string } | null)?.sugestao
  return { mensagem: e instanceof Error && e.message ? e.message : padrao, sugestao: sugestao ?? null }
}

export function use_linha_do_tempo(projeto_id: string, n: number) {
  const [dados, setDados] = useState<RespostaLinhaDoTempo | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<ErroLinhaDoTempo | null>(null)
  const [pendencias_montagem, setPendencias] = useState<PendenciaLinhaDoTempo[]>([])
  // Invalida o cache das URLs da mídia (arquivo regerado com o mesmo nome): só muda quando um job de mídia
  // do projeto termina, não a cada resposta (um PATCH de corte não troca os arquivos).
  const [versao, setVersao] = useState(() => Date.now())
  // Descarta respostas de um episódio que já não é o atual.
  const atual = useRef(`${projeto_id}:${n}`)
  atual.current = `${projeto_id}:${n}`

  const recarregar = useCallback(async (): Promise<void> => {
    const chave = `${projeto_id}:${n}`
    try {
      const r = await obter_linha_do_tempo(projeto_id, n)
      if (chave === atual.current) setDados(r)
    } catch (e: unknown) {
      if (chave === atual.current) setErro(como_erro(e, 'Falha ao carregar a linha do tempo.'))
    } finally {
      if (chave === atual.current) setCarregando(false)
    }
  }, [projeto_id, n])

  useEffect(() => {
    setCarregando(true)
    setDados(null)
    setErro(null)
    setPendencias([])
    void recarregar()
  }, [recarregar])

  // Job de mídia do projeto que termina (voz, imagem, vídeo, palavras, enredo): a linha pode ter mudado.
  useEffect(
    () =>
      useFilaStore.getState().observar((job, anterior) => {
        if (!job.referencia || !REFERENCIA_MIDIA.test(job.referencia)) return
        if (job.referencia.split(':')[1] !== projeto_id) return
        if (job.status !== 'concluido' || anterior === 'concluido') return
        setVersao(Date.now())
        void recarregar()
      }),
    [projeto_id, recarregar],
  )

  // Executa uma ação que devolve a linha nova; erro 422 vira mensagem + lista de pendências.
  async function executar(acao: () => Promise<RespostaLinhaDoTempo>, padrao: string): Promise<boolean> {
    setErro(null)
    setOcupado(true)
    try {
      const r = await acao()
      setDados(r)
      setPendencias([])
      return true
    } catch (e: unknown) {
      setErro(como_erro(e, padrao))
      const problemas = (e as { problemas?: { campo: string; mensagem: string }[] } | null)?.problemas ?? []
      setPendencias(problemas.map((p) => ({ cena_id: '', numero: Number(/(\d+)/.exec(p.campo)?.[1] ?? 0), motivo: p.mensagem })))
      return false
    } finally {
      setOcupado(false)
    }
  }

  const montar = () => executar(() => montar_linha_do_tempo(projeto_id, n), 'Não foi possível montar a linha do tempo.')
  const ajustar = (patch: PatchLinhaDoTempo) =>
    executar(() => ajustar_linha_do_tempo(projeto_id, n, patch), 'Não foi possível ajustar a linha do tempo.')

  // Enfileira a transcrição das falas; os jobs entram na fila e o progresso aparece no painel de jobs.
  async function transcrever(): Promise<void> {
    setErro(null)
    setPendencias([])
    setOcupado(true)
    try {
      const { jobs } = await transcrever_falas(projeto_id)
      for (const j of jobs ?? []) useFilaStore.getState().aplicar({ ...j, nome: 'transcrever_palavras' } as unknown as JobFila)
    } catch (e: unknown) {
      setErro(como_erro(e, 'Não foi possível transcrever as falas.'))
    } finally {
      setOcupado(false)
    }
  }

  return { dados, versao, carregando, ocupado, erro, pendencias_montagem, montar, ajustar, transcrever, recarregar }
}
