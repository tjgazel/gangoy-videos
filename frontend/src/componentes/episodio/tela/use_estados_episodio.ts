// Dados da tela do episódio: episódios, estado de voz e render, prévia, uso de vozes e pacotes de movimento.
// `recarregar_estados` busca tudo em paralelo (uma falha não derruba as outras); `recarregar_tudo` recarrega
// antes o projeto atual. Recarrega ao trocar de episódio e quando um job do projeto muda de status.
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  listar_episodios, listar_pacotes_movimento, listar_vozes, obter_estado_render, obter_estado_voz,
  obter_previa_episodio, uso_vozes,
  type EpisodioApi, type EstadoRender, type EstadoVoz, type PreviaCena, type UsoVoz, type Voz,
} from '@/api'
import { useFilaStore } from '@/stores/fila'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

export interface EstadosEpisodio {
  episodios: EpisodioApi[]
  voz: EstadoVoz | null
  render: EstadoRender | null
  previas: PreviaCena[]
  uso: UsoVoz[]
  vozes: Voz[]
  pacotes: Array<{ id: string; estado: string }>
  recarregar_estados: () => Promise<void>
  recarregar_tudo: () => Promise<void>
}

export function use_estados_episodio(id: string, n: number): EstadosEpisodio {
  const [episodios, setEpisodios] = useState<EpisodioApi[]>([])
  const [voz, setVoz] = useState<EstadoVoz | null>(null)
  const [render, setRender] = useState<EstadoRender | null>(null)
  const [previas, setPrevias] = useState<PreviaCena[]>([])
  const [uso, setUso] = useState<UsoVoz[]>([])
  const [vozes, setVozes] = useState<Voz[]>([])
  const [pacotes, setPacotes] = useState<Array<{ id: string; estado: string }>>([])
  // Projeto e episódio atuais, para descartar respostas atrasadas depois de uma troca.
  const atual = useRef({ id, n, vozes })
  atual.current = { id, n, vozes }

  const recarregar_estados = useCallback(async (): Promise<void> => {
    const { id: alvo, n: ep, vozes: ja_tem } = atual.current
    const [v, r, e, u, p, lv, pv] = await Promise.allSettled([
      obter_estado_voz(alvo),
      obter_estado_render(alvo),
      listar_episodios(alvo),
      uso_vozes(alvo),
      listar_pacotes_movimento(),
      ja_tem.length > 0 ? Promise.resolve(ja_tem) : listar_vozes(),
      obter_previa_episodio(alvo, ep),
    ])
    if (alvo !== atual.current.id) return
    if (lv.status === 'fulfilled') setVozes(lv.value)
    if (v.status === 'fulfilled') setVoz(v.value)
    if (r.status === 'fulfilled') setRender(r.value)
    if (e.status === 'fulfilled') setEpisodios(e.value.episodios)
    if (u.status === 'fulfilled') setUso(u.value)
    if (p.status === 'fulfilled') setPacotes(p.value)
    if (pv.status === 'fulfilled' && ep === atual.current.n) setPrevias(pv.value.cenas)
  }, [])

  const recarregar_tudo = useCallback(async (): Promise<void> => {
    await useProjetoAtualStore.getState().recarregar()
    await recarregar_estados()
  }, [recarregar_estados])

  // Entrada: só os estados. Troca de episódio (setas do cabeçalho): recarrega tudo do novo `n`.
  const primeiro = useRef(true)
  useEffect(() => {
    if (primeiro.current) void recarregar_estados()
    else void recarregar_tudo()
    primeiro.current = false
  }, [id, n, recarregar_estados, recarregar_tudo])

  // Recarrega os estados quando um job do projeto muda de status (mesmo padrão do roteiro).
  const assinatura_jobs = useFilaStore((s) =>
    s.jobs.filter((j) => j.referencia?.includes(`:${id}:`)).map((j) => `${j.id}=${j.status}`).join('|'),
  )
  const assinatura_anterior = useRef(assinatura_jobs)
  useEffect(() => {
    if (assinatura_anterior.current === assinatura_jobs) return
    assinatura_anterior.current = assinatura_jobs
    void recarregar_estados()
  }, [assinatura_jobs, recarregar_estados])

  return { episodios, voz, render, previas, uso, vozes, pacotes, recarregar_estados, recarregar_tudo }
}
