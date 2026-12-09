// Histórico paginado de jobs: página, filtro, carga e recarga com debounce (500 ms) quando a
// fila muda (job atualizado, via observar, ou removido, via fila.jobs).
import { useCallback, useEffect, useRef, useState } from 'react'
import { historico_jobs } from '@/api'
import type { JobResposta } from '@/api'
import { useFilaStore } from '@/stores/fila'

export const POR_PAGINA = 50

export function use_historico_jobs(filtro_inicial: string) {
  const [filtro, set_filtro] = useState(filtro_inicial)
  const [pagina, set_pagina] = useState(1)
  const [jobs, set_jobs] = useState<JobResposta[]>([])
  const [total, set_total] = useState(0)
  const [carregando, set_carregando] = useState(false)
  const [erro, set_erro] = useState('')
  // Valores correntes para os callbacks assíncronos e o temporizador.
  const atual = useRef({ filtro: filtro_inicial, pagina: 1 })
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)

  const carregar = useCallback(async () => {
    const { pagina: p, filtro: f } = atual.current
    set_carregando(true)
    try {
      const r = await historico_jobs(p, f || undefined)
      set_jobs(r.jobs)
      set_total(r.total)
      set_erro('')
    } catch {
      set_erro('Não foi possível carregar os jobs.')
    } finally {
      set_carregando(false)
    }
  }, [])

  const agendar = useCallback(() => {
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => {
      temporizador.current = null
      void carregar()
    }, 500)
  }, [carregar])

  // Troca o filtro e volta à página 1; devolve true se mudou (o chamador limpa a seleção).
  const escolher = useCallback(
    (valor: string): boolean => {
      if (valor === atual.current.filtro) return false
      atual.current.filtro = valor
      set_filtro(valor)
      if (atual.current.pagina === 1) void carregar()
      else {
        atual.current.pagina = 1
        set_pagina(1)
      }
      return true
    },
    [carregar],
  )

  const ir_para = useCallback((p: number) => {
    atual.current.pagina = p
    set_pagina(p)
  }, [])

  // Carga inicial e a cada troca de página (a troca de filtro na página 1 carrega em `escolher`).
  useEffect(() => {
    void carregar()
  }, [pagina, carregar])

  // Atualização de job (observar) e remoção (jobs_removidos mexe em fila.jobs).
  const fila_jobs = useFilaStore((s) => s.jobs)
  const anterior = useRef(fila_jobs)
  useEffect(() => {
    if (anterior.current !== fila_jobs) agendar()
    anterior.current = fila_jobs
  }, [fila_jobs, agendar])
  useEffect(() => useFilaStore.getState().observar(agendar), [agendar])
  useEffect(
    () => () => {
      if (temporizador.current) clearTimeout(temporizador.current)
    },
    [],
  )

  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA))
  return { filtro, pagina, jobs, total, paginas, carregando, erro, set_erro, carregar, escolher, ir_para }
}
