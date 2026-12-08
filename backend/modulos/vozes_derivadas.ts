// F-vozes-femininas · D1/D2 · Catálogo de vozes derivadas (misturas de vozes do Kokoro).
// Pesos 60/40 aprovados de ouvido pelo usuário (tarefa 4.1, 2026-11-21).

import { separar_ajuste } from './voz'

export type FaixaEtaria = 'crianca' | 'adulto' | 'idoso'

export interface VozDerivada { id: string; nome: string; faixa_etaria: FaixaEtaria }

export const VOZES_DERIVADAS: VozDerivada[] = [
  { id: 'pf_dora:60+if_sara:40', nome: 'Dora Sara', faixa_etaria: 'adulto' },
  { id: 'pf_dora:60+ef_dora:40', nome: 'Dora Clara', faixa_etaria: 'adulto' },
  { id: 'pf_dora:60+af_heart:40', nome: 'Dora Heart', faixa_etaria: 'adulto' },
  { id: 'pf_dora:60+bf_emma:40', nome: 'Dora Emma', faixa_etaria: 'adulto' },
  { id: 'pm_alex:60+im_nicola:40', nome: 'Alex Nicola', faixa_etaria: 'adulto' },
  // vozes-por-idade · D1: mesma voz base com ajuste de tom/velocidade.
  { id: 'pf_dora@tom+5', nome: 'Menina 6 anos', faixa_etaria: 'crianca' },
  { id: 'pf_dora@tom+3', nome: 'Menina 12 anos', faixa_etaria: 'crianca' },
  { id: 'pm_alex@tom+5', nome: 'Menino 6 anos', faixa_etaria: 'crianca' },
  { id: 'pm_alex@tom+3', nome: 'Menino 12 anos', faixa_etaria: 'crianca' },
  { id: 'pf_dora@tom-2@vel0.92', nome: 'Vovó', faixa_etaria: 'idoso' },
  { id: 'pm_alex@tom-2@vel0.92', nome: 'Vovô', faixa_etaria: 'idoso' },
  { id: 'pm_santa:60+em_alex:40', nome: 'Santa Alex', faixa_etaria: 'adulto' },
]

// Separa `id:peso+id:peso` em nomes de voz; id simples devolve [id]. Função pura.
export function componentes_da_voz(id: string): string[] {
  return id.split(/\+(?!\d)/).map((parte) => separar_ajuste(parte.split(':')[0].trim()).base).filter((nome) => nome !== '')
}

// Faixa etária de um id de voz: do catálogo; desconhecido (ou voz do motor) -> 'adulto'.
export function faixa_da_voz(id: string, catalogo: VozDerivada[] = VOZES_DERIVADAS): FaixaEtaria {
  return catalogo.find((v) => v.id === id)?.faixa_etaria ?? 'adulto'
}
