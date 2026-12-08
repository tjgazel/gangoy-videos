// voz-provedores · 1.4 · Roteador de síntese e normalização (spec voz-tts — 'Síntese de
// voz por cena', 'Normalização do áudio do provedor' e 'Síntese com voz misturada'; design
// D3). Tudo falso: cliente HTTP, ffmpeg e ponte Kokoro — sem rede, processo ou banco.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { sintetizar, type PedidoSintese } from '../backend/modulos/servico_tts'
import type { ClienteHttp, RequisicaoHttp } from '../backend/modulos/elevenlabs'

let dir = ''
beforeAll(() => { dir = mkdtempSync(path.join(tmpdir(), 'gangoy-roteador-')) })
afterAll(() => { rmSync(dir, { recursive: true, force: true }) })

interface ChamadaHttp { url: string; init: RequisicaoHttp }

// Cliente falso que devolve os bytes de áudio sem rede.
function cliente_audio(bytes = 'MP3-ELEVEN') {
  const chamadas: ChamadaHttp[] = []
  const cliente: ClienteHttp = async (url, init) => {
    chamadas.push({ url, init })
    return {
      ok: true,
      status: 200,
      json: async () => ({}),
      arrayBuffer: async () => Uint8Array.from(Buffer.from(bytes)).buffer as ArrayBuffer,
    }
  }
  return { chamadas, cliente }
}

// Ponte Kokoro falsa: só registra o pedido e grava o arquivo pedido (nunca o Python real).
function kokoro_falso(chamadas: PedidoSintese[]) {
  return async (p: PedidoSintese) => {
    chamadas.push(p)
    writeFileSync(p.saida, 'kokoro')
    return { ok: true }
  }
}

// ffmpeg falso: registra os args e materializa a saída a partir do arquivo de entrada.
function ffmpeg_falso(chamadas: string[][]) {
  return async (args: string[]) => {
    chamadas.push(args)
    const i = args.indexOf('-i')
    writeFileSync(args[args.length - 1], 'normalizado:' + readFileSync(args[i + 1], 'utf8'))
  }
}

function pasta(nome: string): string {
  const p = path.join(dir, nome)
  mkdirSync(p, { recursive: true })
  return p
}

describe('roteador de provedor na síntese', () => {
  it('ElevenLabs ok: normaliza para WAV 24 kHz, sem chamar o Kokoro e sem deixar o bruto', async () => {
    const saida = path.join(pasta('ok'), 'audio.wav')
    const c = cliente_audio()
    const k: PedidoSintese[] = []
    const f: string[][] = []

    const r = await sintetizar(
      { texto: 'oi', voz: 'eleven/abc123', saida, pesos: 'p' },
      kokoro_falso(k),
      undefined,
      ffmpeg_falso(f),
      { chave: 'chave-teste', cliente: c.cliente },
    )

    expect(r.ok).toBe(true)
    expect(r.caminho).toBe(saida)
    expect(k).toHaveLength(0)
    expect(c.chamadas).toHaveLength(1)
    expect(c.chamadas[0].url).toContain('/text-to-speech/abc123')
    expect(c.chamadas[0].init.method).toBe('POST')
    expect(c.chamadas[0].init.headers?.['xi-api-key']).toBe('chave-teste')
    expect(c.chamadas[0].init.body).toContain('"text":"oi"')
    expect(c.chamadas[0].init.body).toContain('"model_id":"eleven_multilingual_v2"')
    // ffmpeg recebe O BRUTO (não a saída) e normaliza para WAV mono 16 bits 24 kHz.
    expect(f).toHaveLength(1)
    expect(f[0].slice(0, 2)).toEqual(['-y', '-i'])
    expect(f[0][2]).not.toBe(saida)
    expect(f[0].join(' ')).toContain('-ac 1 -ar 24000 -c:a pcm_s16le')
    expect(f[0][f[0].length - 1]).toBe(saida)
    expect(readFileSync(saida, 'utf8')).toBe('normalizado:MP3-ELEVEN')
    expect(f[0][2].endsWith('.mp3')).toBe(true)
    // só o audio.wav final ficou na pasta: o MP3 bruto foi apagado.
    expect(readdirSync(path.dirname(saida))).toEqual(['audio.wav'])
    expect(existsSync(f[0][2])).toBe(false)
  })

  it('falha do ElevenLabs preserva o audio.wav anterior e não cai para o Kokoro', async () => {
    const saida = path.join(pasta('falha'), 'audio.wav')
    writeFileSync(saida, 'anterior')
    const k: PedidoSintese[] = []
    const f: string[][] = []
    const cliente: ClienteHttp = async () => ({
      ok: false,
      status: 401,
      json: async () => ({}),
      arrayBuffer: async () => new ArrayBuffer(0),
    })

    const r = await sintetizar(
      { texto: 'oi', voz: 'eleven/abc123', saida, pesos: 'p' },
      kokoro_falso(k),
      undefined,
      ffmpeg_falso(f),
      { chave: 'chave-teste', cliente },
    )

    expect(r.ok).toBe(false)
    expect(r.erro).toMatch(/HTTP 401/)
    expect(r.sugestao).toBeTruthy()
    expect(k).toHaveLength(0)
    expect(f).toHaveLength(0)
    expect(readFileSync(saida, 'utf8')).toBe('anterior')
    expect(readdirSync(path.dirname(saida))).toEqual(['audio.wav'])
  })

  it('sem ffmpeg a nuvem falha sem chamar o provedor e sem gravar a saída', async () => {
    const saida = path.join(pasta('sem-ffmpeg'), 'audio.wav')
    const c = cliente_audio()
    const k: PedidoSintese[] = []

    const r = await sintetizar(
      { texto: 'oi', voz: 'eleven/abc123', saida, pesos: 'p' },
      kokoro_falso(k),
      undefined,
      null,
      { chave: 'chave-teste', cliente: c.cliente },
    )

    expect(r.ok).toBe(false)
    expect(r.erro).toMatch(/ffmpeg/i)
    expect(r.sugestao).toMatch(/ffmpeg/i)
    expect(c.chamadas).toHaveLength(0)
    expect(k).toHaveLength(0)
    expect(existsSync(saida)).toBe(false)
  })

  it('ajuste de tom e mistura são recusados no ElevenLabs, sem nenhuma chamada', async () => {
    const c = cliente_audio()
    const k: PedidoSintese[] = []
    const f: string[][] = []

    for (const voz of ['eleven/abc@tom+3', 'eleven/abc:50+def:50']) {
      const saida = path.join(pasta('recusa'), `${voz.includes('@') ? 'tom' : 'mistura'}.wav`)
      const r = await sintetizar(
        { texto: 'oi', voz, saida, pesos: 'p' },
        kokoro_falso(k),
        undefined,
        ffmpeg_falso(f),
        { chave: 'chave-teste', cliente: c.cliente },
      )
      expect(r.ok).toBe(false)
      expect(r.erro).toMatch(/Kokoro/)
      expect(existsSync(saida)).toBe(false)
    }

    expect(c.chamadas).toHaveLength(0)
    expect(k).toHaveLength(0)
    expect(f).toHaveLength(0)
  })

  it('kokoro/pf_dora@tom+3 tem o mesmo efeito do id legado pf_dora@tom+3', async () => {
    const k: PedidoSintese[] = []
    const f: string[][] = []
    const tts = kokoro_falso(k)
    const ff = ffmpeg_falso(f)

    const novo = path.join(pasta('kokoro'), 'qualificado.wav')
    const r1 = await sintetizar({ texto: 'oi', voz: 'kokoro/pf_dora@tom+3', saida: novo, pesos: 'p' }, tts, undefined, ff)
    const legado = path.join(pasta('kokoro'), 'legado.wav')
    const r2 = await sintetizar({ texto: 'oi', voz: 'pf_dora@tom+3', saida: legado, pesos: 'p' }, tts, undefined, ff)

    expect(r1.ok).toBe(true)
    expect(r2.ok).toBe(true)
    // O prefixo sai antes de separar_ajuste: o Kokoro recebe a voz base nativa.
    expect(k[0].voz).toBe('pf_dora')
    expect(k[1].voz).toBe('pf_dora')
    expect(k[0].velocidade).toBeCloseTo(k[1].velocidade as number, 6)
    expect(f[0].join(' ')).toContain('asetrate=28541,aresample=24000')
    expect(f[0][f[0].indexOf('-af') + 1]).toBe(f[1][f[1].indexOf('-af') + 1])
  })

  it('cancelamento aborta o provedor e não grava a saída', async () => {
    const saida = path.join(pasta('cancelado'), 'audio.wav')
    const ctrl = new AbortController()
    const sinais: AbortSignal[] = []
    const cliente: ClienteHttp = async (_url, init) => {
      if (init.signal) sinais.push(init.signal)
      ctrl.abort()
      throw new DOMException('cancelado', 'AbortError')
    }
    const k: PedidoSintese[] = []
    const f: string[][] = []

    const r = await sintetizar(
      { texto: 'oi', voz: 'eleven/abc123', saida, pesos: 'p' },
      kokoro_falso(k),
      ctrl.signal,
      ffmpeg_falso(f),
      { chave: 'chave-teste', cliente },
    )

    expect(r.ok).toBe(false)
    expect(r.erro).toMatch(/cancelad/i)
    expect(sinais).toHaveLength(1)
    expect(sinais[0].aborted).toBe(true)
    expect(k).toHaveLength(0)
    expect(f).toHaveLength(0)
    expect(existsSync(saida)).toBe(false)
    expect(readdirSync(path.dirname(saida))).toEqual([])
  })
})
