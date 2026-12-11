// vozes-das-referencias · 1.1 · Contrato do perfil do narrador de uma referência (design D1, D3, D6).
// O perfil mora dentro das fichas (JSON); só texto e números, nunca áudio. Os limites vivem só aqui.
import { LIMITES_CHECAGEM_VOZ, type FaixaF0 } from './checagem_voz'
import type { JobResposta } from './job'
import type { FaixaEtariaVozLocalApi, GeneroVozLocalApi, VozLocalApi } from './vozes_locais'

export type SotaqueNarrador = 'brasileiro' | 'europeu' | 'americano' | 'britanico'

export interface PerfilNarrador {
  genero: GeneroVozLocalApi | null // medido pela altura
  faixa_etaria: 'adulto' // presumida
  altura_hz: number | null
  variacao_st: number | null
  ppm_fala: number | null
  tom: string // pt-BR, escrito pelo modelo
  sotaque: SotaqueNarrador | null // presumido pelo idioma
  timbre: number[] | null // 38 números (MFCC), só para evitar
  trechos: number
}

export type PerfilNarradorCanal = Omit<PerfilNarrador, 'timbre' | 'trechos'> & { videos: number }

export const LIMITES_NARRADOR = {
  trechos: { quantidade: 5, duracao_s: 10, minimo: 2 },
  genero: { masculino_abaixo_de: 155, feminino_de: 175, feminino_ate: 280 },
  dispersao_max: 0.25, // (máx − mín) / mediana entre trechos
  alvo_semitons: 3,
  ritmo: { lento_ppm: 140, rapido_ppm: 175 },
  // Faixa interquartil do F0 em semitons (`medir_voz.py`). Calibrado nas medidas reais: narradores de documentário
  // (fala calma e medida) 4,9 / 5,5 / 6,6 st e voz aprovada 3,4 st; antes 2,5 e 5 (provisórios) rotulava 5,9 como expressiva.
  entonacao: { calma_st: 4, expressiva_st: 7.5 },
} as const

export function genero_pela_altura(altura_hz: number | null): GeneroVozLocalApi | null {
  if (altura_hz === null || !Number.isFinite(altura_hz)) return null
  const g = LIMITES_NARRADOR.genero
  if (altura_hz < g.masculino_abaixo_de) return 'masculino'
  if (altura_hz >= g.feminino_de && altura_hz <= g.feminino_ate) return 'feminino'
  return null
}

export function sotaque_do_idioma(idioma: string | null): SotaqueNarrador | null {
  if (idioma === 'pt') return 'brasileiro'
  if (idioma === 'en') return 'americano'
  return null
}

/** Altura de referência ± 3 semitons, limitada à faixa do gênero e da idade; sem altura ou sem cruzamento, a faixa do gênero. */
export function faixa_alvo(
  altura_hz: number | null,
  genero: GeneroVozLocalApi,
  faixa_etaria: FaixaEtariaVozLocalApi = 'adulto',
): FaixaF0 {
  const base = LIMITES_CHECAGEM_VOZ.faixas_f0[genero][faixa_etaria]
  if (altura_hz === null || !Number.isFinite(altura_hz) || altura_hz <= 0) return { ...base }
  const fator = 2 ** (LIMITES_NARRADOR.alvo_semitons / 12)
  const min = Math.max(Math.round(altura_hz / fator), base.min)
  const max = Math.min(Math.round(altura_hz * fator), base.max)
  return min <= max ? { min, max } : { ...base }
}

// vozes-das-referencias · 4.4 · API da voz do narrador pelas referências (design D8).
// GET  /api/projetos/:id/narradores-referencias → RespostaNarradoresReferencias (404 sem a série)
// POST /api/projetos/:id/voz-narrador (PedidoVozNarrador) → 202 RespostaVozNarrador; 400 (referência fora da série ou sem
//      perfil, gênero indefinido, sotaque que não é do idioma do canal), 409 (job de voz do narrador ativo), 503 (sem VoxCPM2)
// POST /api/projetos/:id/voz-narrador/copiar (PedidoCopiarVozNarrador) → 201 RespostaCopiarVozNarrador; 400 (voz que
//      não é narrador desenhado de outra série do mesmo canal)
// Erros: { erro, sugestao } em pt-BR. O job tem `referencia` = `voz_narrador:<projeto_id>`.
export interface PerfilNarradorDaSerie {
  referencia_id: string
  referencia_nome: string
  idioma: string | null
  perfil: PerfilNarradorCanal
}

export interface VozNarradorDoCanal {
  id: string
  voz_id: string // `voxcpm/<id>`
  nome: string
  descricao: string
  semente: number
  genero: GeneroVozLocalApi | null
  faixa_etaria: FaixaEtariaVozLocalApi | null
  serie_id: string
  serie_titulo: string
}

export interface RespostaNarradoresReferencias {
  /** Idioma do canal da série (o da voz a gerar). */
  idioma: 'pt' | 'en'
  perfis: PerfilNarradorDaSerie[]
  vozes_do_canal: VozNarradorDoCanal[]
  /** A série já tem áudio sintetizado (trocar o narrador deixa essas cenas desatualizadas). */
  tem_audio_narrado: boolean
}

export interface PedidoVozNarrador {
  referencia_id: string
  genero?: GeneroVozLocalApi
  faixa_etaria?: FaixaEtariaVozLocalApi
  sotaque?: SotaqueNarrador
}

export interface RespostaVozNarrador { job: JobResposta }
export interface PedidoCopiarVozNarrador { voz_id: string }
export interface RespostaCopiarVozNarrador { voz: VozLocalApi }
