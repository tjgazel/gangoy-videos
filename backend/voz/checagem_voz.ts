// vozes-automaticas · 2.2 · Checagem de voz (design D2, spec checagem-voz).
// Funções puras: decidem a partir de transcrição e medidas já feitas. Os limites vêm só de
// LIMITES_CHECAGEM_VOZ. A checagem nunca lança por falta do transcritor ou do medidor: o item
// afetado fica `nao_verificada`.
import { LIMITES_CHECAGEM_VOZ } from '../../compartilhado/contratos'
import type {
  ChecagemVoz, FaixaF0, ItemChecagem,
} from '../../compartilhado/contratos'
import type { FaixaEtariaVozLocalApi, GeneroVozLocalApi } from '../../compartilhado/contratos/vozes_locais'
import { comparar_pronuncia } from './comparar_pronuncia'
import type { MedidasVoz, MedidorVoz } from './medidor_voz'
import type { Transcritor } from './transcritor'

export interface Transcricao { texto: string; idioma: string }

export type ItemSemelhanca = ChecagemVoz['itens']['semelhanca']

const fmt = (n: number): string => n.toFixed(2).replace('.', ',')

export function item_nao_verificado(motivo: string): ItemChecagem {
  return { estado: 'nao_verificada', valor: null, motivo }
}

/** Idioma e clareza a partir da transcrição do áudio (null = transcritor ausente ou com erro). */
export function avaliar_transcricao(
  texto_falado: string,
  transcricao: Transcricao | null,
  idioma_esperado: string | null,
): { idioma: ItemChecagem; clareza: ItemChecagem } {
  if (!transcricao) {
    const motivo = 'Não foi possível transcrever o áudio.'
    return { idioma: item_nao_verificado(motivo), clareza: item_nao_verificado(motivo) }
  }
  let idioma: ItemChecagem
  if (!idioma_esperado) {
    idioma = item_nao_verificado('Idioma esperado não informado.')
  } else if (transcricao.idioma === idioma_esperado) {
    idioma = { estado: 'ok', valor: transcricao.idioma, motivo: null }
  } else {
    idioma = {
      estado: 'alerta',
      valor: transcricao.idioma,
      motivo: `A voz falou em "${transcricao.idioma}", e o esperado era "${idioma_esperado}".`,
    }
  }
  const { semelhanca } = comparar_pronuncia(texto_falado, transcricao.texto)
  const clareza: ItemChecagem = semelhanca >= LIMITES_CHECAGEM_VOZ.clareza_min
    ? { estado: 'ok', valor: semelhanca, motivo: null }
    : {
      estado: 'alerta',
      valor: semelhanca,
      motivo: `Fala pouco clara: ${fmt(semelhanca)} de semelhança com o texto (mínimo ${fmt(LIMITES_CHECAGEM_VOZ.clareza_min)}).`,
    }
  return { idioma, clareza }
}

/**
 * Altura (F0 mediana, Hz) contra a faixa do gênero e da faixa etária (sem faixa = adulto).
 * Com `faixa_alvo` (altura do perfil), ela substitui a do gênero e o motivo diz "para o perfil".
 */
export function avaliar_altura(
  f0_hz: number | null,
  genero: GeneroVozLocalApi | null,
  faixa_etaria: FaixaEtariaVozLocalApi | null,
  faixa_alvo?: FaixaF0 | null,
): ItemChecagem {
  if (!faixa_alvo && !genero) return item_nao_verificado('Gênero não informado.')
  if (f0_hz === null || !Number.isFinite(f0_hz)) return item_nao_verificado('Não foi possível medir a altura da voz.')
  const faixa = faixa_alvo ?? LIMITES_CHECAGEM_VOZ.faixas_f0[genero as GeneroVozLocalApi][faixa_etaria ?? 'adulto']
  const perfil = faixa_alvo ? ' para o perfil' : ''
  const valor = Math.round(f0_hz * 10) / 10
  if (f0_hz < faixa.min) {
    return { estado: 'alerta', valor, motivo: `Voz grave demais${perfil}: ${valor} Hz (esperado de ${faixa.min} a ${faixa.max} Hz).` }
  }
  if (f0_hz > faixa.max) {
    return { estado: 'alerta', valor, motivo: `Voz aguda demais${perfil}: ${valor} Hz (esperado de ${faixa.min} a ${faixa.max} Hz).` }
  }
  return { estado: 'ok', valor, motivo: null }
}

/** Estado geral: alerta > não verificada > aprovada. */
export function montar_checagem(itens: ChecagemVoz['itens']): ChecagemVoz {
  const estados = [itens.idioma, itens.clareza, itens.altura, itens.semelhanca].map((i) => i.estado)
  const estado = estados.includes('alerta') ? 'alerta' : estados.includes('nao_verificada') ? 'nao_verificada' : 'aprovada'
  return { estado, itens }
}

// ---- Semelhança de timbre (D3) ----

export interface VozDeReferencia { nome: string; mfcc: number[] }
export interface EstatisticaTimbre { media: number[]; desvio: number[] }
/** Vozes do mesmo gênero em uso na série e a estatística (vozes padrão do idioma e gênero) do z-score. */
export interface ReferenciasTimbre { vozes: VozDeReferencia[]; estatistica: EstatisticaTimbre }

/** Cosseno entre os vetores depois de padronizar cada dimensão pela estatística de referência. */
export function semelhanca_timbre(a: number[], b: number[], estatistica: EstatisticaTimbre): number {
  const z = (v: number[]): number[] => v.map((x, i) => (x - (estatistica.media[i] ?? 0)) / (estatistica.desvio[i] || 1))
  const za = z(a)
  const zb = z(b)
  let produto = 0, na = 0, nb = 0
  for (let i = 0; i < za.length; i++) {
    produto += za[i] * zb[i]
    na += za[i] * za[i]
    nb += zb[i] * zb[i]
  }
  if (na === 0 || nb === 0) return 0
  return produto / Math.sqrt(na * nb)
}

export function avaliar_semelhanca(mfcc: number[], refs: ReferenciasTimbre): ItemSemelhanca {
  let maior = -Infinity
  let nome: string | null = null
  for (const voz of refs.vozes) {
    const s = semelhanca_timbre(mfcc, voz.mfcc, refs.estatistica)
    if (s > maior) { maior = s; nome = voz.nome }
  }
  if (nome === null) return { estado: 'ok', valor: null, motivo: null, parecida_com: null }
  const valor = Math.round(maior * 100) / 100
  if (maior >= LIMITES_CHECAGEM_VOZ.semelhanca_max) {
    return {
      estado: 'alerta',
      valor,
      motivo: `Timbre parecido com a voz "${nome}" (${fmt(valor)}; máximo ${fmt(LIMITES_CHECAGEM_VOZ.semelhanca_max)}).`,
      parecida_com: nome,
    }
  }
  return { estado: 'ok', valor, motivo: null, parecida_com: null }
}

// ---- Checagem completa (D1, D2) ----

export interface PedidoChecagem {
  wav: string
  /** Texto falado no áudio. */
  texto: string
  /** Idioma esperado (código do canal); sem ele o item `idioma` não é verificado. */
  idioma?: string | null
  genero?: GeneroVozLocalApi | null
  faixa_etaria?: FaixaEtariaVozLocalApi | null
  /** Altura alvo (Hz); substitui a faixa do gênero e da idade em `altura`. */
  faixa_f0?: FaixaF0 | null
  /** Timbres a evitar (ex.: narradores das referências), somados às vozes da série em `semelhanca`. */
  evitar?: VozDeReferencia[]
  /** Série; sem ela a semelhança de timbre não é comparada. */
  projeto_id?: string | null
  /** Duração do áudio, para o tempo limite do transcritor. */
  duracao_s?: number
}

export interface DepsChecagem {
  transcritor: Pick<Transcritor, 'transcrever_segmentos'>
  medidor: MedidorVoz
  /** Vozes e estatística de referência do pedido; null = indisponível (item não verificado). */
  referencias?: (pedido: PedidoChecagem, signal?: AbortSignal) => Promise<ReferenciasTimbre | null>
}

async function transcrever_seguro(deps: DepsChecagem, pedido: PedidoChecagem, signal?: AbortSignal): Promise<Transcricao | null> {
  try {
    const r = await deps.transcritor.transcrever_segmentos(pedido.wav, pedido.duracao_s ?? 0, signal)
    return r.estado === 'ok' ? { texto: r.texto, idioma: r.idioma } : null
  } catch { return null }
}

async function medir_seguro(deps: DepsChecagem, pedido: PedidoChecagem, signal?: AbortSignal): Promise<MedidasVoz | null> {
  try {
    const r = await deps.medidor.medir(pedido.wav, signal)
    return r.estado === 'ok' ? r.medidas : null
  } catch { return null }
}

async function semelhanca_do_pedido(
  deps: DepsChecagem, pedido: PedidoChecagem, medidas: MedidasVoz | null, signal?: AbortSignal,
): Promise<ItemSemelhanca> {
  const evitar = (pedido.evitar ?? []).filter((v) => v.mfcc.length > 0)
  if (!pedido.projeto_id && evitar.length === 0) return { estado: 'ok', valor: null, motivo: null, parecida_com: null }
  const nao = (motivo: string): ItemSemelhanca => ({ ...item_nao_verificado(motivo), parecida_com: null })
  if (!medidas) return nao('Não foi possível medir o timbre da voz.')
  let refs: ReferenciasTimbre | null = null
  try { refs = deps.referencias ? await deps.referencias(pedido, signal) : null } catch { refs = null }
  if (!refs) return nao('Medidas de referência indisponíveis para comparar o timbre.')
  return avaliar_semelhanca(medidas.mfcc, evitar.length ? { ...refs, vozes: [...refs.vozes, ...evitar] } : refs)
}

/** Transcrição e medição em paralelo (as duas na CPU). Nunca lança. */
export async function checar_audio(deps: DepsChecagem, pedido: PedidoChecagem, signal?: AbortSignal): Promise<ChecagemVoz> {
  const [transcricao, medidas] = await Promise.all([
    transcrever_seguro(deps, pedido, signal),
    medir_seguro(deps, pedido, signal),
  ])
  const { idioma, clareza } = avaliar_transcricao(pedido.texto, transcricao, pedido.idioma ?? null)
  const altura = medidas
    ? avaliar_altura(medidas.f0_mediana_hz, pedido.genero ?? null, pedido.faixa_etaria ?? null, pedido.faixa_f0 ?? null)
    : item_nao_verificado('Não foi possível medir a altura da voz.')
  const semelhanca = await semelhanca_do_pedido(deps, pedido, medidas, signal)
  return montar_checagem({ idioma, clareza, altura, semelhanca })
}
