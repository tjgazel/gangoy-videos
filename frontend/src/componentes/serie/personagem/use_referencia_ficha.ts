// referencias-visuais · 5.1 · Estado da área "Referência visual" do card: pedir candidatas (4 jobs
// `ref_visual:<ficha_id>:<indice>`), escolher, aprovar e remover. Os jobs vêm da fila (SSE); ao acabarem todos,
// a ficha é recarregada para trazer as candidatas. Erros da API e dos jobs ficam em `erro`/`sugestao`.
import { useEffect, useRef, useState } from 'react'
import { aprovar_referencia, ErroApi, gerar_candidatas_referencia, remover_referencia, type Personagem } from '@/api'
import { use_jobs_de } from '@/hooks/use_jobs_de'
import { useFilaStore, type JobFila } from '@/stores/fila'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

export interface PosicaoReferencia {
  indice: number
  status: JobFila['status'] | null
  progresso: number
}

// Os 202 trazem só `{ id, referencia }`: entram na fila como pendentes até o SSE trazer o estado real.
export function aplicar_jobs_pendentes(criados: Array<{ id: string; referencia: string }>): void {
  for (const j of criados) {
    useFilaStore.getState().aplicar({
      id: j.id, referencia: j.referencia, nome: 'render_referencia', gpu: null, prioridade: 'interativo',
      status: 'pendente', mensagem: null, sugestao: null, progresso: 0,
    })
  }
}

export function use_referencia_ficha(personagem: Personagem) {
  const [enviando, set_enviando] = useState(false)
  const [ocupado, set_ocupado] = useState(false)
  const [selecionada, set_selecionada] = useState<number | null>(null)
  const [erro, set_erro] = useState<string | null>(null)
  const [sugestao, set_sugestao] = useState<string | null>(null)
  const jobs = use_jobs_de({ referencia: `ref_visual:${personagem.id}:` })

  const ativos = jobs.filter((j) => j.status === 'pendente' || j.status === 'executando').length
  const gerando = enviando || ativos > 0 || personagem.referencia.gerando
  const posicoes: PosicaoReferencia[] = [1, 2, 3, 4].map((indice) => {
    const j = jobs.find((x) => x.referencia === `ref_visual:${personagem.id}:${indice}`)
    return { indice, status: j?.status ?? null, progresso: j?.progresso ?? 0 }
  })

  // Rodada acabou (ativos foi a zero): recarrega a ficha; job com erro mostra a mensagem dele.
  const antes = useRef(ativos)
  useEffect(() => {
    const ativo_antes = antes.current
    antes.current = ativos
    if (ativo_antes === 0 || ativos > 0) return
    const falho = jobs.find((j) => j.status === 'erro')
    if (falho) mostrar(falho.mensagem || 'Não foi possível gerar a referência.', falho.sugestao)
    set_selecionada(null)
    void useProjetoAtualStore.getState().recarregar_personagens()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativos])

  function mostrar(mensagem: string | null, dica: string | null = null): void {
    set_erro(mensagem)
    set_sugestao(dica)
  }

  function falhou(e: unknown, padrao: string): void {
    mostrar(e instanceof Error && e.message ? e.message : padrao, e instanceof ErroApi ? (e.sugestao ?? null) : null)
  }

  async function gerar(): Promise<void> {
    if (gerando) return
    mostrar(null)
    set_enviando(true)
    try {
      const { jobs: criados } = await gerar_candidatas_referencia(personagem.id)
      aplicar_jobs_pendentes(criados)
      set_selecionada(null)
    } catch (e) {
      falhou(e, 'Não foi possível gerar a referência.')
    } finally {
      set_enviando(false)
    }
  }

  async function agir(acao: () => Promise<unknown>, padrao: string): Promise<void> {
    mostrar(null)
    set_ocupado(true)
    try {
      await acao()
      await useProjetoAtualStore.getState().recarregar_personagens()
      set_selecionada(null)
    } catch (e) {
      falhou(e, padrao)
    } finally {
      set_ocupado(false)
    }
  }

  const aprovar = () => (selecionada === null ? Promise.resolve() : agir(() => aprovar_referencia(personagem.id, selecionada), 'Não foi possível aprovar a referência.'))
  const remover = () => agir(() => remover_referencia(personagem.id), 'Não foi possível remover a referência.')

  return { gerando, ocupado, posicoes, selecionada, set_selecionada, erro, sugestao, gerar, aprovar, remover }
}
