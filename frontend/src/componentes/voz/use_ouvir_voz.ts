// Ouvir a prévia de uma voz (cache e áudio único em `@/componentes/voz/previa_voz`). Guarda qual voz
// está carregando e a mensagem de erro; ignora um segundo pedido enquanto um está em andamento.
import { useCallback, useState } from 'react'
import { tocar_previa } from '@/componentes/voz/previa_voz'

export interface OuvirVoz {
  /** Id da voz cuja prévia está carregando, ou null. */
  carregando: string | null
  erro: string
  limpar_erro: () => void
  /** Sem `texto`, a API fala a frase padrão. */
  ouvir: (voz: string | null | undefined, texto?: string) => Promise<void>
  set_erro: (mensagem: string) => void
}

export function use_ouvir_voz(): OuvirVoz {
  const [carregando, set_carregando] = useState<string | null>(null)
  const [erro, set_erro] = useState('')

  const ouvir = useCallback(async (voz: string | null | undefined, texto?: string) => {
    if (!voz || carregando) return
    set_erro('')
    set_carregando(voz)
    try {
      await (texto === undefined ? tocar_previa(voz) : tocar_previa(voz, texto))
    } catch (e) {
      set_erro(e instanceof Error && e.message ? e.message : 'Não foi possível ouvir a prévia.')
    } finally {
      set_carregando(null)
    }
  }, [carregando])

  return { carregando, erro, limpar_erro: () => set_erro(''), ouvir, set_erro }
}
