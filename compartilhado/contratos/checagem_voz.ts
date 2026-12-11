// vozes-automaticas · 1.2 · Contrato da checagem de voz (design D2, spec checagem-voz).
// Os limites vivem só aqui: o backend e os testes importam esta constante.
import type { FaixaEtariaVozLocalApi, GeneroVozLocalApi } from './vozes_locais'

export type EstadoItem = 'ok' | 'alerta' | 'nao_verificada'

export interface ItemChecagem {
  estado: EstadoItem
  valor: number | string | null
  motivo: string | null
}

export interface ChecagemVoz {
  estado: 'aprovada' | 'alerta' | 'nao_verificada'
  itens: {
    idioma: ItemChecagem
    clareza: ItemChecagem
    altura: ItemChecagem
    semelhanca: ItemChecagem & { parecida_com: string | null }
  }
}

export interface FaixaF0 { min: number; max: number }

const CRIANCA: FaixaF0 = { min: 220, max: 450 }

export const LIMITES_CHECAGEM_VOZ = {
  clareza_min: 0.9,
  semelhanca_max: 0.7,
  tentativas: 8,
  ajuste_apos: 4,
  faixas_f0: {
    masculino: { adulto: { min: 75, max: 195 }, idoso: { min: 75, max: 190 }, crianca: CRIANCA },
    feminino: { adulto: { min: 150, max: 280 }, idoso: { min: 140, max: 265 }, crianca: CRIANCA },
  } satisfies Record<GeneroVozLocalApi, Record<FaixaEtariaVozLocalApi, FaixaF0>>,
} as const

/** Frase neutra falada na checagem de uma voz, por idioma do canal: duas frases (~10 s), para a altura e a clareza não dependerem do texto. */
export const FRASE_NEUTRA: Record<'pt' | 'en', string> = {
  pt: 'Hoje o dia amanheceu claro, e eu fui andando devagar até a praça, onde as pessoas conversavam. Depois do almoço, voltei para casa pensando em tudo o que tinha visto e ouvido pelo caminho.',
  en: 'This morning the sky was clear, and I walked slowly to the square, where people were talking. After lunch, I went back home thinking about everything I had seen and heard along the way.',
}
