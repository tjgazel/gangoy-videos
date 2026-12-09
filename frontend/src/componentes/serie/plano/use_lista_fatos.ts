// Estado e ações da lista de fatos do documento (nível, estimativa, marcar, mover e juntar).
import { useCallback, useEffect, useState } from 'react'
import { juntar_fatos, listar_fatos, salvar_fatos } from '@/api'
import type { EstimativaFatos, FatoDocumento, NivelResumo, RespostaFatos } from '@/api'

export interface ErroLista {
  mensagem: string
  sugestao?: string
}

const itens = (lista: FatoDocumento[]) => lista.map((f) => ({ id: f.id, selecionado: f.selecionado }))

export function use_lista_fatos(projeto_id: string, on_alterado?: (resposta: RespostaFatos) => void) {
  const [nivel, set_nivel] = useState<NivelResumo>('equilibrado')
  const [fatos, set_fatos] = useState<FatoDocumento[]>([])
  const [estimativa, set_estimativa] = useState<EstimativaFatos | null>(null)
  const [carregando, set_carregando] = useState(false)
  const [ocupado, set_ocupado] = useState(false)
  const [erro, set_erro] = useState<ErroLista | null>(null)

  const aplicar = useCallback((r: RespostaFatos) => {
    set_nivel(r.nivel)
    set_fatos(r.fatos)
    set_estimativa(r.estimativa)
  }, [])

  const falha = useCallback((e: unknown) => {
    const x = e as { message?: string; sugestao?: string } | null
    set_erro({ mensagem: x?.message || 'Algo deu errado.', sugestao: x?.sugestao })
  }, [])

  const recarregar = useCallback(async (): Promise<void> => {
    set_carregando(true)
    set_erro(null)
    try {
      aplicar(await listar_fatos(projeto_id))
    } catch (e) {
      falha(e)
    } finally {
      set_carregando(false)
    }
  }, [projeto_id, aplicar, falha])

  useEffect(() => {
    void recarregar()
  }, [recarregar])

  async function alterar(acao: () => Promise<RespostaFatos>): Promise<void> {
    set_ocupado(true)
    set_erro(null)
    try {
      const r = await acao()
      aplicar(r)
      on_alterado?.(r)
    } catch (e) {
      falha(e)
    } finally {
      set_ocupado(false)
    }
  }

  const marcar = (id: string, selecionado: boolean) =>
    alterar(() => salvar_fatos(projeto_id, itens(fatos.map((f) => (f.id === id ? { ...f, selecionado } : f)))))

  const mover = (i: number, delta: -1 | 1) => {
    const j = i + delta
    if (j < 0 || j >= fatos.length) return
    const lista = [...fatos]
    ;[lista[i], lista[j]] = [lista[j], lista[i]]
    return alterar(() => salvar_fatos(projeto_id, itens(lista)))
  }

  const juntar = (i: number) => {
    const a = fatos[i]
    const b = fatos[i + 1]
    if (!a || !b) return
    return alterar(() => juntar_fatos(projeto_id, a.id, b.id))
  }

  return { nivel, fatos, estimativa, carregando, ocupado, erro, limpar_erro: () => set_erro(null), recarregar, marcar, mover, juntar }
}
