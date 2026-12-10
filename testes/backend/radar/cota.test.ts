// descobrir-canais · 2.2 · Cota da YouTube Data API (design D3; radar-nichos "Custo de cota antes de buscar").
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco, obter_config } from '../../../backend/nucleo/banco'
import {
  criar_cota,
  dia_do_pacifico,
  estimar_custo,
  LIMITE_BUSCAS_DIA,
  LIMITE_UNIDADES_DIA,
  UNIDADES_POR_BUSCA,
} from '../../../backend/radar/cota'

const DIR_MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')

let banco: DatabaseSync
beforeEach(() => {
  banco = abrir_banco(':memory:', { dir_migrations: DIR_MIGRATIONS, log: () => {} })
})
afterEach(() => banco.close())

// 2026-12-10 12:00 no Pacífico (UTC-8) = 20:00 UTC.
const MEIO_DIA = Date.parse('2026-12-10T20:00:00Z')

describe('estimar_custo', () => {
  it('4 termos em pt e 3 em en: 7 buscas e o teto de unidades', () => {
    const custo = estimar_custo({ pt: ['a', 'b', 'c', 'd'], en: ['x', 'y', 'z'] }, ['pt', 'en'])
    expect(custo).toEqual({ buscas: 7, unidades: 7 * UNIDADES_POR_BUSCA })
  })

  it('só conta os idiomas do tema', () => {
    expect(estimar_custo({ pt: ['a', 'b'], en: ['x'] }, ['pt'])).toEqual({ buscas: 2, unidades: 2 * UNIDADES_POR_BUSCA })
  })

  it('sem termos, custo zero', () => {
    expect(estimar_custo({}, ['pt', 'en'])).toEqual({ buscas: 0, unidades: 0 })
  })
})

describe('dia_do_pacifico', () => {
  it('usa o fuso do Pacífico, não o UTC', () => {
    expect(dia_do_pacifico(Date.parse('2026-12-10T07:59:00Z'))).toBe('2026-12-09')
    expect(dia_do_pacifico(Date.parse('2026-12-10T08:00:00Z'))).toBe('2026-12-10')
    expect(dia_do_pacifico(Date.parse('2026-07-10T06:59:00Z'))).toBe('2026-07-09')
  })
})

describe('criar_cota', () => {
  it('sem consumo: saldos cheios e a hora em que zera', () => {
    const cota = criar_cota({ banco, agora: () => MEIO_DIA })
    const saldo = cota.saldo()
    expect(saldo.buscas).toEqual({ usado: 0, limite: LIMITE_BUSCAS_DIA, saldo: LIMITE_BUSCAS_DIA })
    expect(saldo.unidades).toEqual({ usado: 0, limite: LIMITE_UNIDADES_DIA, saldo: LIMITE_UNIDADES_DIA })
    expect(saldo.esgotada).toBe(false)
    expect(saldo.zera_em).toBe('2026-12-11T08:00:00.000Z')
  })

  it('soma o consumo e grava em config youtube_cota', () => {
    const cota = criar_cota({ banco, agora: () => MEIO_DIA })
    cota.registrar({ buscas: 3, unidades: 10 })
    cota.registrar({ buscas: 2, unidades: 5 })
    const saldo = cota.saldo()
    expect(saldo.buscas).toMatchObject({ usado: 5, saldo: LIMITE_BUSCAS_DIA - 5 })
    expect(saldo.unidades).toMatchObject({ usado: 15, saldo: LIMITE_UNIDADES_DIA - 15 })
    expect(JSON.parse(obter_config(banco, 'youtube_cota')!)).toEqual({ dia: '2026-12-10', buscas: 5, unidades: 15, esgotada: false })
  })

  it('o saldo nunca fica negativo', () => {
    const cota = criar_cota({ banco, agora: () => MEIO_DIA })
    cota.registrar({ buscas: LIMITE_BUSCAS_DIA + 4, unidades: 0 })
    expect(cota.saldo().buscas.saldo).toBe(0)
  })

  it('virada do dia no Pacífico zera o consumo e a marca de esgotada', () => {
    let agora = MEIO_DIA
    const cota = criar_cota({ banco, agora: () => agora })
    cota.registrar({ buscas: 5, unidades: 50 })
    cota.marcar_esgotada()
    expect(cota.saldo().esgotada).toBe(true)
    agora = Date.parse('2026-12-11T07:59:00Z')
    expect(cota.saldo().buscas.usado).toBe(5)
    agora = Date.parse('2026-12-11T08:00:00Z')
    const saldo = cota.saldo()
    expect(saldo.buscas.usado).toBe(0)
    expect(saldo.unidades.usado).toBe(0)
    expect(saldo.esgotada).toBe(false)
  })

  it('a hora de zerar respeita o horário de verão do Pacífico', () => {
    const cota = criar_cota({ banco, agora: () => Date.parse('2026-07-10T20:00:00Z') })
    expect(cota.saldo().zera_em).toBe('2026-07-11T07:00:00.000Z')
    const virada = criar_cota({ banco, agora: () => Date.parse('2026-11-01T15:00:00Z') })
    expect(virada.saldo().zera_em).toBe('2026-11-02T08:00:00.000Z')
  })

  it('marcar esgotada vale mesmo com saldo local', () => {
    const cota = criar_cota({ banco, agora: () => MEIO_DIA })
    cota.marcar_esgotada()
    const saldo = cota.saldo()
    expect(saldo.esgotada).toBe(true)
    expect(saldo.buscas.saldo).toBe(LIMITE_BUSCAS_DIA)
  })

  it('config corrompida volta ao zero', () => {
    banco.prepare("INSERT INTO config (chave, valor) VALUES ('youtube_cota', 'lixo')").run()
    const cota = criar_cota({ banco, agora: () => MEIO_DIA })
    expect(cota.saldo().buscas.usado).toBe(0)
  })
})

describe('teto de unidades da busca', () => {
  it('cobre todos os lotes de videos.list que o job faz', async () => {
    const { CANAIS_POR_BUSCA, CANAIS_POR_LOTE_VIDEOS, UNIDADES_POR_BUSCA } = await import('../../../backend/radar/cota')
    const { ITENS_UPLOADS, TAMANHO_LOTE } = await import('../../../backend/radar/youtube_api')
    expect(CANAIS_POR_LOTE_VIDEOS * ITENS_UPLOADS).toBeLessThanOrEqual(TAMANHO_LOTE)
    expect(UNIDADES_POR_BUSCA).toBe(1 + CANAIS_POR_BUSCA + Math.ceil(CANAIS_POR_BUSCA / CANAIS_POR_LOTE_VIDEOS))
  })
})
