// Tradução da ficha (4.3): job `traducao:<projeto>:personagem:<id>:visual`; ao terminar, recarrega os personagens.
import { useEffect, useState } from 'react'
import { traduzir_campo, type Personagem } from '@/api'
import type { DirecaoTraducao } from '@/componentes/comum/campo_bilingue'
import { useFilaStore, type JobFila } from '@/stores/fila'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

export function use_traducao_personagem(personagem: Personagem, on_erro: (mensagem: string) => void) {
  const [enviando, set_enviando] = useState(false)
  const referencia = `traducao:${personagem.projeto_id}:personagem:${personagem.id}:visual`
  const job_ativo = useFilaStore((s) =>
    s.jobs.some((j) => j.referencia === referencia && (j.status === 'pendente' || j.status === 'executando')),
  )
  const traduzindo = enviando || job_ativo

  useEffect(
    () =>
      useFilaStore.getState().observar((job: JobFila, anterior: string | null) => {
        if (job.referencia !== referencia) return
        if ((job.status === 'concluido' || job.status === 'erro') && anterior !== job.status) {
          void useProjetoAtualStore.getState().recarregar_personagens()
        }
      }),
    [referencia],
  )

  async function traduzir(direcao: DirecaoTraducao): Promise<void> {
    if (traduzindo) return
    set_enviando(true)
    try {
      const { jobs } = await traduzir_campo(personagem.projeto_id, {
        alvo: 'personagem', chave: personagem.id, campo: 'visual', direcao,
      })
      for (const j of jobs ?? []) useFilaStore.getState().aplicar(j as never)
    } catch (e) {
      on_erro(e instanceof Error && e.message ? e.message : 'Não foi possível traduzir a ficha.')
    } finally {
      set_enviando(false)
    }
  }

  return { traduzindo, traduzir }
}
