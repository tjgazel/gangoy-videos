// vozes-automaticas · 2.1 · Medidor de voz (D1). Spawn falso: sem Python nem librosa.
import { describe, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import { criar_medidor_voz } from '../../../backend/voz/medidor_voz'

interface Roteiro { saida?: string; erro?: string; codigo?: number; mudo?: boolean }

class FilhoFalso extends EventEmitter {
  stdout = new EventEmitter()
  stderr = new EventEmitter()
  stdin = { on: () => this.stdin, write: () => true, end: () => undefined }
  morto = false
  constructor(roteiro: Roteiro) {
    super()
    if (roteiro.mudo) return
    setTimeout(() => {
      if (roteiro.saida) this.stdout.emit('data', Buffer.from(roteiro.saida))
      if (roteiro.erro) this.stderr.emit('data', Buffer.from(roteiro.erro))
      this.emit('close', roteiro.codigo ?? 0)
    }, 0)
  }
  kill = vi.fn((): boolean => {
    if (!this.morto) { this.morto = true; setTimeout(() => this.emit('close', null), 0) }
    return true
  })
}

const MFCC = Array.from({ length: 38 }, (_, i) => i / 10)
const JSON_OK = JSON.stringify({ f0_mediana_hz: 140.5, mfcc: MFCC, duracao_s: 3.2 })

function montar(roteiro: Roteiro, extra: { pronto?: () => boolean | Promise<boolean>; timeout_ms?: number } = {}) {
  const chamadas: { binario: string; args: string[]; env?: NodeJS.ProcessEnv }[] = []
  const spawn = vi.fn((binario: string, args: string[], ops: { env?: NodeJS.ProcessEnv }) => {
    chamadas.push({ binario, args, env: ops.env })
    return new FilhoFalso(roteiro)
  })
  const m = criar_medidor_voz({
    spawn,
    python: 'C:/py/python.exe',
    script: 'C:/app/ferramentas/tts/medir_voz.py',
    site: 'C:/app/ferramentas/voz_local/site',
    pronto: extra.pronto ?? (() => true),
    ...(extra.timeout_ms !== undefined ? { timeout_ms: extra.timeout_ms } : {}),
  })
  return { m, spawn, chamadas }
}

describe('medidor de voz', () => {
  it('devolve as medidas do JSON e chama o script com o WAV', async () => {
    const { m, chamadas } = montar({ saida: JSON_OK })
    const r = await m.medir('C:/x/voz.wav')
    expect(r).toEqual({ estado: 'ok', medidas: { f0_mediana_hz: 140.5, mfcc: MFCC, duracao_s: 3.2 } })
    expect(chamadas[0].binario).toBe('C:/py/python.exe')
    expect(chamadas[0].args).toEqual(['C:/app/ferramentas/tts/medir_voz.py', 'C:/x/voz.wav'])
  })

  it('aceita f0 nulo (sem trecho com voz)', async () => {
    const { m } = montar({ saida: JSON.stringify({ f0_mediana_hz: null, mfcc: MFCC, duracao_s: 1 }) })
    const r = await m.medir('a.wav')
    expect(r).toMatchObject({ estado: 'ok', medidas: { f0_mediana_hz: null } })
  })

  it('passa o ambiente: UTF-8, pasta de pacotes e sem GPU', async () => {
    const { m, chamadas } = montar({ saida: JSON_OK })
    await m.medir('a.wav')
    const env = chamadas[0].env!
    expect(env.PYTHONIOENCODING).toBe('utf-8')
    expect(env.GANGOY_VOZ_LOCAL_SITE).toBe('C:/app/ferramentas/voz_local/site')
    expect(env.CUDA_VISIBLE_DEVICES).toBe('')
  })

  it('JSON sem mfcc de 38 números vira erro', async () => {
    const curto = montar({ saida: JSON.stringify({ f0_mediana_hz: 100, mfcc: [1, 2], duracao_s: 1 }) })
    expect((await curto.m.medir('a.wav')).estado).toBe('erro')
    const sem = montar({ saida: JSON.stringify({ f0_mediana_hz: 100, duracao_s: 1 }) })
    expect((await sem.m.medir('a.wav')).estado).toBe('erro')
    const lixo = montar({ saida: 'não é json' })
    expect((await lixo.m.medir('a.wav')).estado).toBe('erro')
  })

  it('saída diferente de 0 vira erro em pt-BR com o final do stderr', async () => {
    const { m } = montar({ codigo: 1, erro: 'linha1\nBoom' })
    const r = await m.medir('a.wav')
    expect(r).toMatchObject({ estado: 'erro' })
    expect((r as { mensagem: string }).mensagem).toContain('Boom')
  })

  it('não instalado vira ausente, sem abrir processo', async () => {
    const { m, spawn } = montar({ saida: JSON_OK }, { pronto: () => false })
    expect(await m.medir('a.wav')).toEqual({ estado: 'ausente' })
    expect(spawn).not.toHaveBeenCalled()
  })

  it('timeout mata o processo e vira erro', async () => {
    const { m } = montar({ mudo: true }, { timeout_ms: 20 })
    const r = await m.medir('a.wav')
    expect(r).toMatchObject({ estado: 'erro' })
  })

  it('abort mata o processo e vira erro; já abortado nem abre', async () => {
    const { m, spawn } = montar({ mudo: true })
    const c = new AbortController()
    const p = m.medir('a.wav', c.signal)
    setTimeout(() => c.abort(), 5)
    expect((await p).estado).toBe('erro')
    const c2 = new AbortController()
    c2.abort()
    const antes = spawn.mock.calls.length
    expect((await m.medir('a.wav', c2.signal)).estado).toBe('erro')
    expect(spawn.mock.calls.length).toBe(antes)
  })

  // vozes-das-referencias · 1.2 · `f0_variacao_st` opcional (design D2).
  it('aceita f0_variacao_st e o devolve nas medidas', async () => {
    const { m } = montar({ saida: JSON.stringify({ f0_mediana_hz: 120, f0_variacao_st: 3.4, mfcc: MFCC, duracao_s: 3.2 }) })
    expect(await m.medir('a.wav')).toEqual({ estado: 'ok', medidas: { f0_mediana_hz: 120, f0_variacao_st: 3.4, mfcc: MFCC, duracao_s: 3.2 } })
  })

  it('sem f0_variacao_st (saída antiga) continua válido e não inventa o campo', async () => {
    const { m } = montar({ saida: JSON_OK })
    const r = await m.medir('a.wav')
    expect(r.estado).toBe('ok')
    if (r.estado === 'ok') expect('f0_variacao_st' in r.medidas).toBe(false)
  })

  it('f0_variacao_st nulo é aceito; fora do formato vira erro', async () => {
    const nulo = montar({ saida: JSON.stringify({ f0_mediana_hz: null, f0_variacao_st: null, mfcc: MFCC, duracao_s: 1 }) })
    expect(await nulo.m.medir('a.wav')).toMatchObject({ estado: 'ok', medidas: { f0_variacao_st: null } })
    const ruim = montar({ saida: JSON.stringify({ f0_mediana_hz: 120, f0_variacao_st: 'alta', mfcc: MFCC, duracao_s: 1 }) })
    expect((await ruim.m.medir('a.wav')).estado).toBe('erro')
  })
})
