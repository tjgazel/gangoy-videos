// Aba Episódios: kanban com a situação de cada episódio; clicar abre o editor do episódio.
import { useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router'
import { useShallow } from 'zustand/react/shallow'
import { KanbanEpisodios } from '@/componentes/serie/kanban_episodios'
import { useFilaStore } from '@/stores/fila'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

// Número do episódio pela referência do job de cenas: `enredo:<id>:ep_<n>`.
function episodio_do_job(referencia: string | null, id: string | null): number | null {
  const prefixo = `enredo:${id}:ep_`
  if (!referencia?.startsWith(prefixo)) return null
  const n = Number(referencia.slice(prefixo.length))
  return Number.isInteger(n) ? n : null
}

// Primeiro episódio não concluído com cenas; senão o primeiro sem cenas cujo anterior está concluído (ou o 1).
function proximo_episodio(eps: { numero: number; concluido: boolean }[], com_cenas: (n: number) => boolean): number | null {
  if (eps.length === 0) return null
  const aberto = eps.find((e) => !e.concluido && com_cenas(e.numero))
  if (aberto) return aberto.numero
  const sem_cenas = eps.find((e, i) => !com_cenas(e.numero) && (i === 0 || eps[i - 1]!.concluido))
  return sem_cenas ? sem_cenas.numero : 1
}

export default function AbaEpisodios() {
  const navigate = useNavigate()
  const { id, episodios, cenas, estado_render, estado_voz } = useProjetoAtualStore(
    useShallow((s) => ({ id: s.id, episodios: s.episodios, cenas: s.cenas, estado_render: s.estado_render, estado_voz: s.estado_voz })),
  )
  const jobs = useFilaStore((s) => s.jobs)
  const observar = useFilaStore((s) => s.observar)

  const jobs_ativos = useMemo(() => {
    const ativos = new Set<number>()
    for (const job of jobs) {
      const n = episodio_do_job(job.referencia, id)
      if (n !== null && (job.status === 'pendente' || job.status === 'executando')) ativos.add(n)
    }
    return [...ativos]
  }, [jobs, id])

  // Mensagem do último job de cenas com erro de cada episódio; sem job, o motivo da listagem.
  const erros = useMemo(() => {
    const resultado: Record<number, string> = {}
    const ultimo: Record<number, number> = {}
    for (const job of jobs) {
      const n = episodio_do_job(job.referencia, id)
      if (n === null || job.status !== 'erro' || !job.mensagem) continue
      const criado = job.criado_em ?? 0
      if (ultimo[n] === undefined || criado >= ultimo[n]) {
        ultimo[n] = criado
        resultado[n] = job.mensagem
      }
    }
    for (const ep of episodios) {
      if (ep.estado === 'erro' && ep.motivo && !(ep.numero in resultado)) resultado[ep.numero] = ep.motivo
    }
    return resultado
  }, [jobs, id, episodios])

  const proximo = useMemo(
    () => proximo_episodio(episodios, (n) => cenas.some((c) => c.episodio === n)),
    [episodios, cenas],
  )

  // Job do projeto que termina (concluído ou com erro) recarrega episódios, cenas e mídia.
  useEffect(
    () =>
      observar((job, anterior) => {
        const atual = useProjetoAtualStore.getState()
        if (!atual.id || !job.referencia?.includes(`:${atual.id}:`)) return
        if ((job.status === 'concluido' || job.status === 'erro') && anterior !== job.status) void atual.recarregar()
      }),
    [observar],
  )

  return (
    <KanbanEpisodios
      episodios={episodios}
      cenas={cenas}
      estado_render={estado_render}
      estado_voz={estado_voz}
      jobs_ativos={jobs_ativos}
      erros={erros}
      proximo={proximo}
      on_abrir={(numero) => void navigate(`/projetos/${id}/episodios/${numero}`)}
    />
  )
}
