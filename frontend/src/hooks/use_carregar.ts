// Carrega dados assíncronos com `carregando`/`erro`. Cancela com AbortController ao desmontar ou
// trocar `deps`. As funções de `@/api` ainda não aceitam AbortSignal: quando não o usarem, o hook
// só ignora o resultado obsoleto (a requisição termina, mas não atualiza o estado).
import { useCallback, useEffect, useRef, useState } from 'react'

export interface Carregamento<T> {
  dados: T | null
  carregando: boolean
  erro: unknown
  recarregar: () => Promise<void>
}

export function use_carregar<T>(buscar: (sinal: AbortSignal) => Promise<T>, deps: readonly unknown[]): Carregamento<T> {
  const [dados, set_dados] = useState<T | null>(null)
  const [carregando, set_carregando] = useState(true)
  const [erro, set_erro] = useState<unknown>(null)
  const buscar_ref = useRef(buscar)
  buscar_ref.current = buscar
  const controle = useRef<AbortController | null>(null)

  const executar = useCallback(async () => {
    controle.current?.abort()
    const ctl = new AbortController()
    controle.current = ctl
    set_carregando(true)
    set_erro(null)
    try {
      const r = await buscar_ref.current(ctl.signal)
      if (!ctl.signal.aborted) set_dados(r)
    } catch (e) {
      if (!ctl.signal.aborted) set_erro(e)
    } finally {
      if (!ctl.signal.aborted) set_carregando(false)
    }
  }, [])

  useEffect(() => {
    void executar()
    return () => controle.current?.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [executar, ...deps])

  return { dados, carregando, erro, recarregar: executar }
}
