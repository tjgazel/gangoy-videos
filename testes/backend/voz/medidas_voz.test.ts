// vozes-automaticas · 2.3 · Medidas das vozes e referências de timbre (D3). Medidor e síntese falsos.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { banco_temporario, projeto_de_teste, semear_vozes, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import type { MedidorVoz, MedidasVoz } from '../../../backend/voz/medidor_voz'
import {
  carregar_medidas_padrao, criar_referencias_timbre, estatistica_referencia, gravar_medidas_voz, ler_medidas_voz,
} from '../../../backend/voz/medidas_voz'

const vetor = (v: number): number[] => Array.from({ length: 38 }, (_, i) => v + i)
const medida = (v: number): MedidasVoz => ({ f0_mediana_hz: 120, mfcc: vetor(v), duracao_s: 3 })

let tmp: BancoTemporario
let pasta: string
let arquivo: string

beforeEach(() => {
  tmp = banco_temporario()
  pasta = mkdtempSync(path.join(tmpdir(), 'gangoy-medidas-'))
  arquivo = path.join(pasta, 'medidas.json')
})
afterEach(() => { tmp.fechar(); rmSync(pasta, { recursive: true, force: true }) })

function escrever_padrao(vozes: Record<string, MedidasVoz>): void {
  const corpo = Object.fromEntries(Object.entries(vozes).map(([id, m]) => [id, { f0_mediana_hz: m.f0_mediana_hz, mfcc: m.mfcc }]))
  writeFileSync(arquivo, JSON.stringify({ versao: 1, vozes: corpo }))
}

describe('medidas na coluna', () => {
  it('grava e lê as medidas da voz; sem medida devolve null', () => {
    semear_vozes(tmp.banco, [{ id: 'v1', genero: 'masculino' }])
    expect(ler_medidas_voz(tmp.banco, 'v1')).toBeNull()
    gravar_medidas_voz(tmp.banco, 'v1', medida(1))
    expect(ler_medidas_voz(tmp.banco, 'v1')).toEqual(medida(1))
  })

  it('coluna com lixo conta como sem medida', () => {
    semear_vozes(tmp.banco, [{ id: 'v1', genero: 'masculino' }])
    tmp.banco.prepare("UPDATE vozes_locais SET medidas = 'lixo' WHERE id = 'v1'").run()
    expect(ler_medidas_voz(tmp.banco, 'v1')).toBeNull()
  })
})

describe('medidas das vozes padrão', () => {
  it('arquivo ausente ou inválido: null', () => {
    expect(carregar_medidas_padrao(arquivo)).toBeNull()
    writeFileSync(arquivo, '{ruim')
    expect(carregar_medidas_padrao(arquivo)).toBeNull()
  })

  it('estatística por idioma e gênero: média e desvio de cada dimensão', () => {
    escrever_padrao({ 'padrao-narrador_m': medida(0), 'padrao-adulto_m1': medida(2), 'padrao-narrador_f': medida(50) })
    const padrao = carregar_medidas_padrao(arquivo)!
    const e = estatistica_referencia(padrao, 'pt', 'masculino')!
    expect(e.media[0]).toBeCloseTo(1, 6)
    expect(e.desvio[0]).toBeCloseTo(1, 6)
    expect(e.media).toHaveLength(38)
  })

  it('com menos de duas vozes do idioma e gênero: null', () => {
    escrever_padrao({ 'padrao-narrador_m': medida(0) })
    expect(estatistica_referencia(carregar_medidas_padrao(arquivo)!, 'pt', 'masculino')).toBeNull()
  })
})

describe('referências de timbre da série', () => {
  const pedido = (projeto_id: string) => ({ wav: 'a.wav', texto: 't', idioma: 'pt', genero: 'masculino', projeto_id }) as const

  function montar(medir: MedidorVoz['medir'] = async () => ({ estado: 'ok', medidas: medida(7) })) {
    const medidor: MedidorVoz = { medir: vi.fn(medir) }
    const limpar = vi.fn()
    const sintetizar_neutra = vi.fn(async () => ({ wav: 'neutra.wav', limpar }))
    const referencias = criar_referencias_timbre({ banco: tmp.banco, arquivo_medidas_padrao: arquivo, medidor, sintetizar_neutra })
    return { referencias, medidor, sintetizar_neutra, limpar }
  }

  function cenario(): string {
    escrever_padrao({ 'padrao-narrador_m': medida(0), 'padrao-adulto_m1': medida(2) })
    semear_vozes(tmp.banco, [
      { id: 'rafael', genero: 'masculino' }, { id: 'ana', genero: 'feminino' }, { id: 'sem_medida', genero: 'masculino' },
    ])
    tmp.banco.prepare("UPDATE vozes_locais SET nome = 'Rafael' WHERE id = 'rafael'").run()
    gravar_medidas_voz(tmp.banco, 'rafael', medida(10))
    gravar_medidas_voz(tmp.banco, 'ana', medida(30))
    const projeto = projeto_de_teste(tmp.banco)
    tmp.banco.prepare("UPDATE projetos SET voz_narrador = 'voxcpm/rafael' WHERE id = ?").run(projeto)
    const inserir = tmp.banco.prepare(
      "INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, criado_em, voz, genero) VALUES (?, ?, ?, 'x', 's', 1, ?, ?)")
    inserir.run('p1', projeto, 'Ana', 'voxcpm/ana', 'feminino')
    inserir.run('p2', projeto, 'Beto', 'voxcpm/sem_medida', 'masculino')
    inserir.run('p3', projeto, 'Caio', 'pf_dora', 'masculino')
    return projeto
  }

  it('só vozes do mesmo gênero em uso; usa a coluna sem medir; mede a que falta uma vez só', async () => {
    const projeto = cenario()
    const { referencias, medidor, sintetizar_neutra, limpar } = montar()
    const r = (await referencias(pedido(projeto)))!
    expect(r.vozes.map((v) => v.nome).sort()).toEqual(['Rafael', 'sem_medida'])
    expect(r.vozes.find((v) => v.nome === 'Rafael')!.mfcc).toEqual(vetor(10))
    expect(medidor.medir).toHaveBeenCalledTimes(1)
    expect(sintetizar_neutra).toHaveBeenCalledTimes(1)
    expect(limpar).toHaveBeenCalledTimes(1)
    expect(ler_medidas_voz(tmp.banco, 'sem_medida')).toEqual(medida(7))
    await referencias(pedido(projeto))
    expect(medidor.medir).toHaveBeenCalledTimes(1)
  })

  it('voz que não pôde ser medida é ignorada', async () => {
    const projeto = cenario()
    const { referencias } = montar(async () => ({ estado: 'erro', mensagem: 'x' }))
    const r = (await referencias(pedido(projeto)))!
    expect(r.vozes.map((v) => v.nome)).toEqual(['Rafael'])
  })

  it('voz padrão em uso usa o arquivo do pacote, sem medir', async () => {
    const projeto = cenario()
    tmp.banco.prepare("UPDATE projetos SET voz_narrador = 'voxcpm/padrao-narrador_m' WHERE id = ?").run(projeto)
    semear_vozes(tmp.banco, [{ id: 'padrao-narrador_m', genero: 'masculino' }])
    const { referencias, medidor } = montar()
    const r = (await referencias(pedido(projeto)))!
    expect(r.vozes.some((v) => v.mfcc[0] === 0)).toBe(true)
    expect(medidor.medir).toHaveBeenCalledTimes(1) // só a "sem_medida"
  })

  it('sem o arquivo de referência: null (item não verificado)', async () => {
    const projeto = cenario()
    rmSync(arquivo)
    const { referencias } = montar()
    expect(await referencias(pedido(projeto))).toBeNull()
  })

  it('sem gênero no pedido: nada a comparar', async () => {
    const projeto = cenario()
    const { referencias } = montar()
    const r = (await referencias({ ...pedido(projeto), genero: null }))!
    expect(r.vozes).toEqual([])
  })
})
