// vozes-automaticas · 3.2 · Busca da variação aprovada (design D4, D7): sintetiza a frase neutra com a
// descrição e uma semente por tentativa, checa o áudio e para na primeira `aprovada`. Síntese, checagem e
// progresso são injetados; o `signal` interrompe entre as tentativas e dentro delas.
import path from 'node:path'
import {
  FRASE_NEUTRA,
  LIMITES_CHECAGEM_VOZ,
  type ChecagemVoz,
  type FaixaF0,
} from '../../compartilhado/contratos/checagem_voz'
import type { FaixaEtariaVozLocalApi, GeneroVozLocalApi } from '../../compartilhado/contratos/vozes_locais'
import { ajustar_altura, type SentidoAjusteAltura } from './descrever_voz'
import type { PedidoChecagem, VozDeReferencia } from './checagem_voz'

const SEMENTE_MAX = 2 ** 31 - 1
const PASSO_SEMENTE = 7919

export interface PedidoSinteseBusca {
  texto: string
  descricao: string
  semente: number
  /** WAV final (já normalizado) a gravar. */
  saida: string
}

export interface DepsBuscaVoz {
  sintetizar: (pedido: PedidoSinteseBusca, signal?: AbortSignal) => Promise<void>
  checar: (pedido: PedidoChecagem, signal?: AbortSignal) => Promise<ChecagemVoz>
  /** Tentativa atual (1..total), antes de sintetizá-la. */
  reportar: (tentativa: number, total: number) => void
}

export interface PedidoBuscaVoz {
  /** Chave das sementes determinísticas (personagem: o id; narrador: `narrador:<projeto_id>:<n>`). */
  chave_semente: string
  /** Descrição base (moldura + traços); o ajuste de altura é acrescentado aqui. */
  descricao: string
  idioma: 'pt' | 'en'
  genero: GeneroVozLocalApi
  faixa_etaria: FaixaEtariaVozLocalApi
  /** Altura alvo do perfil; sem ela vale a faixa do gênero e da idade. */
  faixa_f0?: FaixaF0 | null
  /** Timbres a evitar, repassados à checagem. */
  evitar?: VozDeReferencia[]
  projeto_id: string
  /** Pasta dos áudios temporários (o chamador a cria e a apaga). */
  pasta: string
}

export interface VozAprovada { descricao: string; semente: number; tentativa: number }

export interface ResultadoBuscaVoz {
  aprovada: VozAprovada | null
  tentativas: number
  /** Motivos únicos de alerta e de não verificação, em ordem de aparição (para o resumo do job). */
  motivos: string[]
}

/** Semente determinística da chave: hash FNV-1a, deslocado por tentativa. */
export function semente_da_tentativa(chave: string, indice: number): number {
  let h = 0x811c9dc5
  for (let i = 0; i < chave.length; i++) h = Math.imul(h ^ chave.charCodeAt(i), 0x01000193) >>> 0
  return (h + indice * PASSO_SEMENTE) % SEMENTE_MAX
}

// Sentido do ajuste quando a altura falhou: F0 abaixo da faixa pede voz mais aguda, acima pede mais grave.
function sentido_da_falha(c: ChecagemVoz, pedido: PedidoBuscaVoz): SentidoAjusteAltura | null {
  const { altura } = c.itens
  if (altura.estado !== 'alerta' || typeof altura.valor !== 'number') return null
  const faixa = pedido.faixa_f0 ?? LIMITES_CHECAGEM_VOZ.faixas_f0[pedido.genero][pedido.faixa_etaria]
  if (altura.valor < faixa.min) return 'mais_aguda'
  if (altura.valor > faixa.max) return 'mais_grave'
  return null
}

function motivos_da(c: ChecagemVoz): string[] {
  const { idioma, clareza, altura, semelhanca } = c.itens
  return [idioma, clareza, altura, semelhanca].filter((i) => i.estado !== 'ok' && i.motivo).map((i) => i.motivo as string)
}

export async function buscar_variacao_voz(
  deps: DepsBuscaVoz,
  pedido: PedidoBuscaVoz,
  signal?: AbortSignal,
): Promise<ResultadoBuscaVoz> {
  const total = LIMITES_CHECAGEM_VOZ.tentativas
  const texto = FRASE_NEUTRA[pedido.idioma]
  const motivos: string[] = []
  let sentido_ativo: SentidoAjusteAltura | null = null
  let sequencia = null as { sentido: SentidoAjusteAltura; quantas: number } | null
  let feitas = 0

  for (let i = 0; i < total; i++) {
    signal?.throwIfAborted()
    feitas = i + 1
    deps.reportar(feitas, total)
    const descricao = sentido_ativo ? ajustar_altura(pedido.descricao, sentido_ativo) : pedido.descricao
    const semente = semente_da_tentativa(pedido.chave_semente, i)
    const saida = path.join(pedido.pasta, `tentativa_${feitas}.wav`)
    let checagem: ChecagemVoz
    try {
      await deps.sintetizar({ texto, descricao, semente, saida }, signal)
      signal?.throwIfAborted()
      checagem = await deps.checar({
        wav: saida, texto, idioma: pedido.idioma, genero: pedido.genero,
        faixa_etaria: pedido.faixa_etaria, projeto_id: pedido.projeto_id,
        faixa_f0: pedido.faixa_f0, evitar: pedido.evitar,
      }, signal)
    } catch (erro) {
      if (signal?.aborted) throw erro
      const m = erro instanceof Error && erro.message ? erro.message : 'Falha ao sintetizar a variação.'
      if (!motivos.includes(m)) motivos.push(m)
      sequencia = null
      continue
    }
    signal?.throwIfAborted()
    if (checagem.estado === 'aprovada') return { aprovada: { descricao, semente, tentativa: feitas }, tentativas: feitas, motivos }
    for (const m of motivos_da(checagem)) if (!motivos.includes(m)) motivos.push(m)

    const sentido = sentido_da_falha(checagem, pedido)
    sequencia = sentido ? { sentido, quantas: sequencia?.sentido === sentido ? sequencia.quantas + 1 : 1 } : null
    if (sequencia && sequencia.quantas >= LIMITES_CHECAGEM_VOZ.ajuste_apos) sentido_ativo = sequencia.sentido
  }
  return { aprovada: null, tentativas: feitas, motivos }
}
