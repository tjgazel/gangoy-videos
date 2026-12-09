// Ações por cena da tela do episódio: salvar edições (e recarregar tudo) e enfileirar a geração de mídia.
// O erro (mensagem + sugestão do backend) fica no estado e é limpo a cada nova ação.
import { useState } from 'react'
import { editar_cena, gerar_video_cena, gerar_voz_cena, renderizar_cena } from '@/api'
import type { TipoGeracao } from '../cena/estado_cena'
import type { CamposCena } from '../cena/use_campos_cena'

export interface ErroEpisodio {
  mensagem: string
  sugestao: string | null
}

function registrar(e: unknown, padrao: string): ErroEpisodio {
  const sugestao = (e as { sugestao?: string } | null)?.sugestao
  return { mensagem: e instanceof Error ? e.message : padrao, sugestao: sugestao ?? null }
}

export function use_acoes_cena(id: string, recarregar_tudo: () => Promise<void>) {
  const [erro, setErro] = useState<ErroEpisodio | null>(null)
  const [salvando, setSalvando] = useState<number | null>(null)

  async function salvar(ordem: number, campos: CamposCena): Promise<void> {
    setErro(null)
    setSalvando(ordem)
    try {
      await editar_cena(id, ordem, campos)
      await recarregar_tudo()
    } catch (e: unknown) {
      setErro(registrar(e, 'Falha ao salvar a cena.'))
    } finally {
      setSalvando(null)
    }
  }

  async function gerar(ordem: number, tipo: TipoGeracao): Promise<void> {
    setErro(null)
    try {
      if (tipo === 'voz') await gerar_voz_cena(id, ordem)
      else if (tipo === 'imagem') await renderizar_cena(id, ordem)
      else await gerar_video_cena(id, ordem)
    } catch (e: unknown) {
      setErro(registrar(e, 'Falha ao enfileirar a geração.'))
    }
  }

  return { erro, salvando, salvar, gerar }
}
