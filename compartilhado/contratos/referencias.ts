// estudar-referencias · 1.3 · Contrato das referências estudadas localmente (design D8; spec
// estudo-referencias). Vídeo avulso e arquivo local viram uma referência com 1 vídeo.
// Erros: { erro, sugestao } em pt-BR (400 nos dados inválidos).
import type { PerfilNarrador, PerfilNarradorCanal } from './narrador'

export type TipoReferencia = 'canal' | 'video' | 'arquivo'
export type EstadoReferencia = 'listando' | 'pronta' | 'estudando' | 'estudada' | 'erro'
export type EstadoVideoReferencia = 'pendente' | 'estudando' | 'estudado' | 'erro'

// Seleção de vídeos de um canal: de 1 a 10; a pré-seleção marca 3 outliers e 2 recentes.
export const MIN_SELECAO = 1
export const MAX_SELECAO = 10
export const PADRAO_OUTLIERS = 3
export const PADRAO_RECENTES = 2

export interface MarcoFicha {
  tempo_s: number
  texto: string
}

export interface FichaVideo {
  medidos: {
    duracao_s: number
    planos: number
    duracao_media_plano_s: number
    cortes_por_minuto: number
    palavras_por_minuto: number | null
    idioma: string | null
    lufs: number | null
    silencio_percentual: number | null
    trilha_percentual: number | null
  }
  descritos: {
    estilo_visual: string
    personagem_fixo: boolean | null
    texto_na_tela: string
    paleta: string
    estrutura: string
    gancho: MarcoFicha | null
    primeira_virada: MarcoFicha | null
    tom: string
    transicoes: string
  }
  fala_medida: boolean // false quando não há transcritor ("não medida")
  licoes: string[]
  como_reproduzir: string
  quadros: string[] // arquivos em referencias/<id>/quadros/<video>/
  narrador?: PerfilNarrador | null // ausente nas fichas antigas (lido como nulo)
}

export interface FichaCanal {
  padrao: string[]
  variacoes: string[]
  medias: {
    duracao_s: number
    cortes_por_minuto: number
    palavras_por_minuto: number | null
    lufs: number | null
  }
  licoes: string[]
  narrador?: PerfilNarradorCanal | null // ausente nas fichas antigas (lido como nulo)
}

export interface VideoReferencia {
  id: string
  referencia_id: string
  video_id: string // id do YouTube ou nome do arquivo local
  titulo: string
  duracao_s: number
  views: number | null
  publicado_em: string | null // ISO
  selecionado: boolean
  estado: EstadoVideoReferencia
  erro: string | null
  ficha: FichaVideo | null
  atualizada_em: number
}

export interface Referencia {
  id: string
  tipo: TipoReferencia
  url: string | null // nula no arquivo local
  nome: string
  idioma: string | null
  estado: EstadoReferencia
  erro: string | null
  ficha_canal: FichaCanal | null
  criada_em: number
  atualizada_em: number
  videos: VideoReferencia[]
  canais: CanalDaReferencia[] // canais que esta referência inspira (estudio-base 4.6)
}

export interface CanalDaReferencia {
  id: string
  nome: string
}

export interface RespostaReferencia {
  referencia: Referencia
}

export interface RespostaListaReferencias {
  referencias: Referencia[]
}

// `POST /api/referencias`: com `estudar`, o estudo dos vídeos pré-selecionados é enfileirado quando a
// listagem do canal termina; link já cadastrado estuda só o que ainda não tem ficha (sem trocar a seleção).
export interface PedidoReferencia {
  url: string
  estudar?: boolean
}
