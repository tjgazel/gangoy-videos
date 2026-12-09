// vozes-padrao · 4.5 · Estado das vozes padrão (quantas faltam e o aviso de "prontas"), com restaurar e
// fechar o aviso. Falha ao ler não bloqueia a tela: só some o aviso. Erros das ações vão a `on_erro`.
import { useCallback, useEffect, useState } from 'react'
import { fechar_aviso_vozes_padrao, obter_vozes_padrao, restaurar_vozes_padrao } from '@/api'

const mensagem_de = (e: unknown, padrao: string) => (e instanceof Error && e.message ? e.message : padrao)

export function use_vozes_padrao(on_erro: (mensagem: string | null) => void, on_vozes_alteradas?: () => void) {
  const [faltam, set_faltam] = useState(0)
  const [aviso, set_aviso] = useState<'pendente' | 'visto' | null>(null)
  const [restaurando, set_restaurando] = useState(false)

  const carregar = useCallback(async () => {
    try {
      const r = await obter_vozes_padrao()
      set_faltam(r.faltam)
      set_aviso(r.aviso)
    } catch {
      set_faltam(0)
      set_aviso(null)
    }
  }, [])
  useEffect(() => { void carregar() }, [carregar])

  async function fechar_aviso(): Promise<void> {
    set_aviso('visto')
    try {
      await fechar_aviso_vozes_padrao()
    } catch (e) {
      on_erro(mensagem_de(e, 'Não foi possível fechar o aviso das vozes padrão.'))
    }
  }

  async function restaurar(): Promise<void> {
    set_restaurando(true)
    on_erro(null)
    try {
      await restaurar_vozes_padrao()
      set_faltam(0)
      on_vozes_alteradas?.()
    } catch (e) {
      on_erro(mensagem_de(e, 'Não foi possível restaurar as vozes padrão.'))
    } finally {
      set_restaurando(false)
    }
  }

  return { faltam, aviso, restaurando, recarregar: carregar, fechar_aviso, restaurar }
}
