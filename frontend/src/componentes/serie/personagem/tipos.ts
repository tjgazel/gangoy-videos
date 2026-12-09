// Tipos do card de personagem (alterações enviadas ao salvar e valores do formulário).
import type { FaixaEtaria } from '@/api'

export type Genero = 'feminino' | 'masculino' | null

export interface AlteracoesPersonagem {
  nome?: string
  descricao_visual?: string
  descricao_visual_en?: string | null
  genero?: Genero
  faixa_etaria?: FaixaEtaria | null
  voz?: string | null
}

export interface ValoresPersonagem {
  nome: string
  descricao: string
  descricao_en: string
  genero: Genero
  faixa: FaixaEtaria
  voz: string | null
}
