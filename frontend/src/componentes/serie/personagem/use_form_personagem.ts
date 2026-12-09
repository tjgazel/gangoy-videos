// Estado do formulário do card de personagem (projetos-e-cast · 5.2 · D-9): valores editáveis, só os campos
// alterados vão ao `salvar` do pai e, se o salvamento falhar, os campos voltam ao valor salvo (rollback).
import { useEffect, useMemo, useState } from 'react'
import type { Personagem, VozLocalApi } from '@/api'
import type { AlteracoesPersonagem, ValoresPersonagem } from './tipos'

function valores_de(p: Personagem): ValoresPersonagem {
  return {
    nome: p.nome,
    descricao: p.descricao_visual,
    descricao_en: p.descricao_visual_en ?? '',
    genero: p.genero,
    faixa: p.faixa_etaria ?? 'adulto',
    voz: p.voz,
  }
}

export function alteracoes_de(p: Personagem, v: ValoresPersonagem): AlteracoesPersonagem {
  const a: AlteracoesPersonagem = {}
  const nome_limpo = v.nome.trim()
  if (nome_limpo !== p.nome) a.nome = nome_limpo
  if (v.descricao !== p.descricao_visual) a.descricao_visual = v.descricao
  if (v.descricao_en !== (p.descricao_visual_en ?? '')) a.descricao_visual_en = v.descricao_en.trim() === '' ? null : v.descricao_en
  if (v.genero !== p.genero) a.genero = v.genero
  if (v.faixa !== (p.faixa_etaria ?? 'adulto')) a.faixa_etaria = v.faixa
  if (v.voz !== p.voz) a.voz = v.voz
  return a
}

const mensagem = (e: unknown, padrao: string) => (e instanceof Error && e.message ? e.message : padrao)

export function use_form_personagem(
  personagem: Personagem,
  salvar: (alteracoes: AlteracoesPersonagem) => Promise<void>,
  on_vozes_alteradas?: () => void,
) {
  const [valores, set_valores] = useState(() => valores_de(personagem))
  const [salvando, set_salvando] = useState(false)
  const [erro, set_erro] = useState<string | null>(null)

  // Ficha nova vinda do pai (recarregada do servidor): os campos acompanham.
  useEffect(() => set_valores(valores_de(personagem)), [personagem])

  const alteracoes = useMemo(() => alteracoes_de(personagem, valores), [personagem, valores])
  const alterado = Object.keys(alteracoes).length > 0

  function mudar<K extends keyof ValoresPersonagem>(campo: K, valor: ValoresPersonagem[K]): void {
    set_valores((v) => ({ ...v, [campo]: valor }))
  }

  async function salvar_alteracoes(): Promise<void> {
    if (!alterado || salvando) return
    set_salvando(true)
    set_erro(null)
    try {
      await salvar(alteracoes)
    } catch (e) {
      set_valores(valores_de(personagem))
      set_erro(mensagem(e, 'Não foi possível salvar o personagem.'))
    } finally {
      set_salvando(false)
    }
  }

  // Voz criada pelo cartão: o catálogo é recarregado pelo pai e a voz nova é atribuída pelo `salvar`.
  async function atribuir_voz_criada(nova: VozLocalApi): Promise<void> {
    on_vozes_alteradas?.()
    set_salvando(true)
    set_erro(null)
    try {
      await salvar({ voz: nova.voz_id })
    } catch (e) {
      set_erro(mensagem(e, 'Não foi possível atribuir a voz criada.'))
    } finally {
      set_salvando(false)
    }
  }

  return { valores, mudar, alterado, salvando, erro, set_erro, salvar_alteracoes, atribuir_voz_criada }
}
