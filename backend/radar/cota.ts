// descobrir-canais · 2.2 · Cota diária da YouTube Data API v3 (design D3).
// Todos os números "a confirmar" com a chave real (tarefa 7.3) ficam aqui, num só lugar:
// `search.list` tem balde próprio de buscas por dia; os demais métodos somam unidades.
// O dia é o do fuso do Pacífico (a cota zera à meia-noite de lá). O consumo fica em
// `config`, chave `youtube_cota`.
import type { DatabaseSync } from 'node:sqlite'
import { definir_config, obter_config } from '../nucleo/banco'
import type { CustoBusca, IdiomaRadar, LimiteCota, SaldoCota, TermosTema } from '../../compartilhado/contratos/radar'

export const LIMITE_BUSCAS_DIA = 100
export const LIMITE_UNIDADES_DIA = 10_000
const FUSO_COTA = 'America/Los_Angeles'
const CHAVE_COTA = 'youtube_cota'

// Custo de cada chamada (a confirmar): `search.list` conta no balde de buscas; as outras, em unidades.
export const CUSTO_SEARCH_LIST: CustoBusca = { buscas: 1, unidades: 0 }
export const CUSTO_CHANNELS_LIST: CustoBusca = { buscas: 0, unidades: 1 }
export const CUSTO_PLAYLIST_ITEMS_LIST: CustoBusca = { buscas: 0, unidades: 1 }
export const CUSTO_VIDEOS_LIST: CustoBusca = { buscas: 0, unidades: 1 }

// Teto de unidades por busca (termo × idioma): lotes de canais + uploads por canal + lotes de vídeos.
const LOTES_CANAIS_POR_BUSCA = 1
export const CANAIS_POR_BUSCA = 30
// Canais por chamada de videos.list: 50 ids por lote ÷ 15 uploads por canal.
export const CANAIS_POR_LOTE_VIDEOS = 3
const LOTES_VIDEOS_POR_BUSCA = Math.ceil(CANAIS_POR_BUSCA / CANAIS_POR_LOTE_VIDEOS)
export const UNIDADES_POR_BUSCA =
  LOTES_CANAIS_POR_BUSCA * CUSTO_CHANNELS_LIST.unidades +
  CANAIS_POR_BUSCA * CUSTO_PLAYLIST_ITEMS_LIST.unidades +
  LOTES_VIDEOS_POR_BUSCA * CUSTO_VIDEOS_LIST.unidades

export interface EstadoCota {
  dia: string
  buscas: number
  unidades: number
  esgotada: boolean
}

// Custo da busca com os termos atuais: uma chamada de `search.list` por termo e idioma do tema.
export function estimar_custo(termos: TermosTema, idiomas: IdiomaRadar[]): CustoBusca {
  const buscas = idiomas.reduce((soma, idioma) => soma + (termos[idioma]?.length ?? 0), 0)
  return { buscas, unidades: buscas * UNIDADES_POR_BUSCA }
}

const formato_dia = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO_COTA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

// `YYYY-MM-DD` do instante no fuso do Pacífico.
export function dia_do_pacifico(instante: number): string {
  return formato_dia.format(new Date(instante))
}

// Primeiro instante do dia seguinte no Pacífico (busca binária: respeita o horário de verão).
function proxima_virada(agora: number): number {
  const dia = dia_do_pacifico(agora)
  let dentro = Math.floor(agora / 1000) * 1000
  let fora = dentro + 26 * 3_600_000
  while (fora - dentro > 1000) {
    const meio = dentro + Math.floor((fora - dentro) / 2000) * 1000
    if (dia_do_pacifico(meio) === dia) dentro = meio
    else fora = meio
  }
  return fora
}

function limite(usado: number, teto: number): LimiteCota {
  return { usado, limite: teto, saldo: Math.max(0, teto - usado) }
}

export interface OpcoesCota {
  banco: DatabaseSync
  agora?: () => number
}

export function criar_cota(opcoes: OpcoesCota) {
  const { banco } = opcoes
  const agora = opcoes.agora ?? Date.now

  // Consumo do dia atual; dia anterior ou valor ilegível voltam a zero.
  function estado(): EstadoCota {
    const hoje = dia_do_pacifico(agora())
    const vazio: EstadoCota = { dia: hoje, buscas: 0, unidades: 0, esgotada: false }
    const bruto = obter_config(banco, CHAVE_COTA)
    if (!bruto) return vazio
    try {
      const lido = JSON.parse(bruto) as Partial<EstadoCota>
      if (lido.dia !== hoje || typeof lido.buscas !== 'number' || typeof lido.unidades !== 'number') return vazio
      return { dia: hoje, buscas: lido.buscas, unidades: lido.unidades, esgotada: lido.esgotada === true }
    } catch {
      return vazio
    }
  }

  const gravar = (e: EstadoCota): void => definir_config(banco, CHAVE_COTA, JSON.stringify(e))

  function registrar(custo: CustoBusca): void {
    const e = estado()
    gravar({ ...e, buscas: e.buscas + custo.buscas, unidades: e.unidades + custo.unidades })
  }

  function marcar_esgotada(): void {
    gravar({ ...estado(), esgotada: true })
  }

  function saldo(): SaldoCota {
    const e = estado()
    return {
      buscas: limite(e.buscas, LIMITE_BUSCAS_DIA),
      unidades: limite(e.unidades, LIMITE_UNIDADES_DIA),
      esgotada: e.esgotada,
      zera_em: new Date(proxima_virada(agora())).toISOString(),
    }
  }

  return { registrar, marcar_esgotada, saldo }
}

export type Cota = ReturnType<typeof criar_cota>
