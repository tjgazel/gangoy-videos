// estudio-base · 1.2 · D5/D6 · Contrato do canal: cadastro, marca (cores, fonte dos títulos e logo)
// e referências estudadas vinculadas. Datas em epoch ms, como os projetos.
import type { EstadoReferencia } from './referencias'

export type IdiomaCanal = 'pt' | 'en'

// D6 · Fontes locais (@fontsource) oferecidas para os títulos.
export const FONTES_TITULOS = ['Inter', 'JetBrains Mono', 'Bebas Neue', 'Oswald', 'Playfair Display', 'Cinzel'] as const
export type FonteTitulos = (typeof FONTES_TITULOS)[number]

export interface MarcaCanal {
  cor_principal: string
  cor_destaque: string
  fonte_titulos: FonteTitulos
  logo: string | null
}

export const MARCA_PADRAO: MarcaCanal = {
  cor_principal: '#7C5CFF',
  cor_destaque: '#F5B700',
  fonte_titulos: 'Inter',
  logo: null,
}

export interface ReferenciaDoCanal {
  id: string
  nome: string
  idioma: string | null
  estado: EstadoReferencia
}

export interface Canal {
  id: string
  nome: string
  publico: string
  feito_para_criancas: boolean
  idioma: IdiomaCanal
  marca: MarcaCanal
  criado_em: number
  atualizado_em: number
}

export interface CanalNaLista extends Canal {
  num_series: number
}

export interface CanalDetalhado extends Canal {
  referencias: ReferenciaDoCanal[]
}
