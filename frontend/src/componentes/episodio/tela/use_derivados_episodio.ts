// Valores derivados da tela do episódio: cenas do episódio, estados de mídia, progresso e pré-requisitos.
// Puro sobre os estados carregados e o projeto atual; não chama a API.
import { useMemo } from 'react'
import type { Cena, EpisodioApi, EstadoRender, EstadoVoz } from '@/api'
import { valor_do_modo } from '@/lib/modo_video'
import { progresso_midia } from '@/componentes/serie/kanban'
import { useFilaStore } from '@/stores/fila'
import { cenas_jobs, useProjetoAtualStore } from '@/stores/projeto_atual'
import { estado_da_cena, faixa_duracao_modo } from './estado_episodio'

export interface ProgressoEpisodio {
  cenas: number
  voz_prontas: number
  voz_total: number
  imagens_prontas: number
  videos_prontos: number
  total: number
}

export function use_derivados_episodio(
  n: number,
  episodios: EpisodioApi[],
  voz: EstadoVoz | null,
  render: EstadoRender | null,
  kits: Array<{ id: string; estado: string }>,
) {
  const todas = useProjetoAtualStore((s) => s.cenas)
  const personagens = useProjetoAtualStore((s) => s.personagens)
  const projeto = useProjetoAtualStore((s) => s.projeto)
  const projeto_id = useProjetoAtualStore((s) => s.id)
  const jobs = useFilaStore((s) => s.jobs)

  const episodio = episodios.find((e) => e.numero === n) ?? null
  const cenas = useMemo<Cena[]>(() => todas.filter((c) => c.episodio === n).sort((a, b) => a.ordem - b.ordem), [todas, n])
  const jobs_cena = useMemo(() => cenas_jobs({ id: projeto_id }, jobs), [projeto_id, jobs])
  const falantes = useMemo(() => ['narrador', ...personagens.map((p) => p.nome)], [personagens])
  const estados = useMemo(
    () => Object.fromEntries(cenas.map((c) => [c.ordem, estado_da_cena(c, voz, render, jobs_cena[c.ordem])])),
    [cenas, voz, render, jobs_cena],
  )
  const faixa = faixa_duracao_modo(projeto?.modo_video)

  const pesos_video_ok = kit_video_ok(valor_do_modo(projeto?.modo_video, projeto?.modelo_movimento), kits)

  const progresso = useMemo<ProgressoEpisodio>(() => {
    const base = progresso_midia(cenas, render, voz)
    const videos = cenas.filter((c) => {
      const r = render?.cenas.find((x) => x.ordem === c.ordem)
      return !!r && r.video && !r.video_desatualizado
    }).length
    return { ...base, cenas: cenas.length, videos_prontos: videos }
  }, [cenas, render, voz])

  return {
    episodio,
    cenas,
    jobs_cena,
    falantes,
    estados,
    faixa,
    pesos_video_ok,
    progresso,
    anterior_concluido: episodios.find((e) => e.numero === n - 1)?.concluido ?? false,
    seguinte_tem_cenas: (episodios.find((e) => e.numero === n + 1)?.cenas ?? 0) > 0,
  }
}

// kits-e-motores · 4.4 · Ken Burns não precisa de pesos; o movimento por IA exige o kit `video_ia` instalado.
export function kit_video_ok(modo: string, kits: ReadonlyArray<{ id: string; estado: string }>): boolean {
  return modo === 'ken_burns' || kits.find((k) => k.id === 'video_ia')?.estado === 'instalado'
}
