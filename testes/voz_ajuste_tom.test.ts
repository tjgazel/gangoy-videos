// vozes-por-idade · 1.1 · Ajuste de tom na síntese (spec voz-tts — "Voz com ajuste de tom").
// TTS e ffmpeg falsos: nunca o Kokoro nem o ffmpeg reais.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { genero_da_voz, separar_ajuste } from '../backend/modulos/voz'
import { sintetizar, type PedidoSintese } from '../backend/modulos/servico_tts'

let dir = ''
beforeAll(() => { dir = mkdtempSync(path.join(tmpdir(), 'gangoy-ajuste-')) })
afterAll(() => { rmSync(dir, { recursive: true, force: true }) })

function montar() {
  const pedidos: PedidoSintese[] = []
  const chamadas: string[][] = []
  const tts = async (p: PedidoSintese) => { pedidos.push(p); writeFileSync(p.saida, 'bruto'); return { ok: true } }
  const ffmpeg = async (args: string[]) => {
    chamadas.push(args)
    const i = args.indexOf('-i')
    writeFileSync(args[args.length - 1], 'ajustado:' + readFileSync(args[i + 1], 'utf8'))
  }
  return { pedidos, chamadas, tts, ffmpeg }
}

describe('separar_ajuste', () => {
  it('voz sem sufixo', () => {
    expect(separar_ajuste('pm_alex')).toEqual({ base: 'pm_alex', tom: null, vel: null })
  })
  it('tom e velocidade', () => {
    expect(separar_ajuste('pf_dora@tom-2@vel0.92')).toEqual({ base: 'pf_dora', tom: -2, vel: 0.92 })
    expect(separar_ajuste('pm_alex@tom+3')).toEqual({ base: 'pm_alex', tom: 3, vel: null })
  })
  it('fora da faixa ou sufixo desconhecido lança com a faixa', () => {
    expect(() => separar_ajuste('pm_alex@tom+9')).toThrow(/entre −6 e \+6 semitons/)
    expect(() => separar_ajuste('pm_alex@vel1.5')).toThrow(/0\.8 e 1\.2/)
    expect(() => separar_ajuste('pm_alex@foo1')).toThrow()
  })
  it('genero_da_voz funciona com sufixo', () => {
    expect(genero_da_voz('pf_dora@tom+3')).toBe('feminino')
  })
})

describe('sintetizar com ajuste', () => {
  it('Tom aplicado na cena', async () => {
    const m = montar()
    const saida = path.join(dir, 'audio.wav')
    const r = await sintetizar({ texto: 'oi', voz: 'pm_alex@tom+3', saida, pesos: 'p' }, m.tts, undefined, m.ffmpeg)
    expect(r.ok).toBe(true)
    expect(m.pedidos).toHaveLength(1)
    expect(m.pedidos[0].voz).toBe('pm_alex')
    expect(m.pedidos[0].saida).not.toBe(saida)
    expect(m.pedidos[0].velocidade).toBeCloseTo(0.840896, 6)
    expect(m.chamadas[0].join(' ')).toContain('asetrate=28541,aresample=24000')
    expect(m.chamadas[0].join(' ')).not.toMatch(/rubberband|atempo/)
    expect(readFileSync(saida, 'utf8')).toBe('ajustado:bruto')
    expect(existsSync(m.pedidos[0].saida)).toBe(false)
  })
  it('Vovô: tom -2 e vel 0.92', async () => {
    const m = montar()
    const saida = path.join(dir, 'vovo.wav')
    const r = await sintetizar({ texto: 'oi', voz: 'pm_alex@tom-2@vel0.92', saida, pesos: 'p' }, m.tts, undefined, m.ffmpeg)
    expect(r.ok).toBe(true)
    expect(m.pedidos[0].voz).toBe('pm_alex')
    expect(m.pedidos[0].velocidade).toBeCloseTo(1.032665, 6)
    expect(m.chamadas[0].join(' ')).toContain('asetrate=21382,aresample=24000')
  })
  it('Sufixo inválido não chama o TTS', async () => {
    const m = montar()
    const r = await sintetizar({ texto: 'oi', voz: 'pm_alex@tom+9', saida: path.join(dir, 'x.wav'), pesos: 'p' }, m.tts, undefined, m.ffmpeg)
    expect(r.ok).toBe(false)
    expect(r.erro).toMatch(/−6 e \+6/)
    expect(m.pedidos).toHaveLength(0)
  })
  it('voz sem sufixo não chama o ffmpeg', async () => {
    const m = montar()
    const saida = path.join(dir, 'puro.wav')
    const r = await sintetizar({ texto: 'oi', voz: 'pm_alex', saida, pesos: 'p' }, m.tts, undefined, m.ffmpeg)
    expect(r.ok).toBe(true)
    expect(m.pedidos[0].saida).toBe(saida)
    expect(m.chamadas).toHaveLength(0)
    expect(m.pedidos[0].velocidade ?? 1).toBe(1)
  })
})
