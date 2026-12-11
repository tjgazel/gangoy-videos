// vozes-automaticas · 4.3 (D10) · "Gerar voz" no cartão: POST /api/personagens/:id/voz-automatica e job
// `voz_auto:<personagem_id>`. Enquanto o POST ou o job estiver ativo, o botão fica "Gerando voz…". Ao terminar,
// recarrega personagens e avisa o pai para recarregar o catálogo de vozes; job com erro mostra a mensagem do job.
import { useEffect, useRef, useState } from 'react'
import { gerar_voz_automatica, type Personagem } from '@/api'
import { useFilaStore, type JobFila } from '@/stores/fila'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

export function use_gerar_voz(
  personagem: Personagem,
  on_erro: (mensagem: string | null) => void,
  on_vozes_alteradas?: () => void,
) {
  const [enviando, set_enviando] = useState(false)
  const referencia = `voz_auto:${personagem.id}`
  const job = useFilaStore((s) => s.jobs.find((j) => j.referencia === referencia) ?? null)
  const job_ativo = job?.status === 'pendente' || job?.status === 'executando'
  const gerando = enviando || job_ativo

  // Transição ativo → concluído/erro do job (vista pelo store, que o SSE e o 202 alimentam).
  const anterior = useRef<string | null>(job?.status ?? null)
  useEffect(() => {
    const antes = anterior.current
    anterior.current = job?.status ?? null
    if (!job || antes === job.status || (antes !== 'pendente' && antes !== 'executando')) return
    if (job.status === 'erro') on_erro(job.mensagem || 'Não foi possível gerar a voz.')
    if (job.status === 'concluido' || job.status === 'erro') {
      void useProjetoAtualStore.getState().recarregar_personagens()
      on_vozes_alteradas?.()
    }
  }, [job, on_erro, on_vozes_alteradas])

  async function gerar(): Promise<void> {
    if (gerando) return
    on_erro(null)
    set_enviando(true)
    try {
      const { job } = await gerar_voz_automatica(personagem.id)
      useFilaStore.getState().aplicar(job as unknown as JobFila)
    } catch (e) {
      on_erro(e instanceof Error && e.message ? e.message : 'Não foi possível gerar a voz.')
    } finally {
      set_enviando(false)
    }
  }

  return { gerando, gerar }
}
