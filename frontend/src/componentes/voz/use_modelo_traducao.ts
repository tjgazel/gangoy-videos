// vozes-padrao · 4.10/4.11 · Modelo do Ollama que traduz a descrição da voz para o inglês.
// Com projeto aberto e sem `escolher_modelo`, vale o modelo do projeto. Fora de um projeto (tela
// Sistema), ou com `escolher_modelo`, lista os modelos do Ollama (o do projeto, se existir, ou o 1º já
// escolhido). `modelos` = null: ainda carregando (nem campo nem aviso); lista vazia: sem Ollama.
import { useEffect, useState } from 'react'
import { listar_modelos_ollama } from '@/api'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

export interface ModeloTraducao {
  usa_campo: boolean
  modelos: string[] | null
  escolhido: string | null
  set_escolhido: (modelo: string | null) => void
  /** Modelo a enviar na prévia ('' = nenhum). */
  modelo: string
}

export function use_modelo_traducao(escolher_modelo: boolean | undefined): ModeloTraducao {
  const do_projeto = useProjetoAtualStore((s) => s.projeto?.modelo?.trim() || '')
  const usa_campo = !!escolher_modelo || !do_projeto
  const [modelos, set_modelos] = useState<string[] | null>(null)
  const [escolhido, set_escolhido] = useState<string | null>(null)

  useEffect(() => {
    if (!usa_campo) return
    let ativo = true
    void (async () => {
      let lista: string[]
      try {
        lista = (await listar_modelos_ollama()).map((m) => m.nome)
      } catch {
        lista = []
      }
      if (!ativo) return
      set_modelos(lista)
      set_escolhido(lista.includes(do_projeto) ? do_projeto : (lista[0] ?? null))
    })()
    return () => { ativo = false }
    // Só na montagem (o original lia o modelo do projeto uma vez, em onMounted).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { usa_campo, modelos, escolhido, set_escolhido, modelo: (usa_campo ? escolhido : do_projeto) || '' }
}
