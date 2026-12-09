// vozes-gratis · 3.2 · Transcritor (design D5). Spawn falso: sem Python, sem
// whisper, sem ffmpeg. O filho falso devolve a stdout configurada e fecha com o
// código escolhido; no modo "mudo" só fecha quando é morto.
import { describe, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import { criar_transcritor, limite_segmentos_ms, TIMEOUT_PADRAO_MS } from '../../../backend/voz/transcritor'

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

function montar(roteiro: Roteiro, extra: { pronto?: () => boolean | Promise<boolean>; timeout_ms?: number } = {}) {
  const filhos: FilhoFalso[] = []
  const chamadas: { binario: string; args: string[]; env?: NodeJS.ProcessEnv }[] = []
  const spawn = vi.fn((binario: string, args: string[], ops: { env?: NodeJS.ProcessEnv }) => {
    const f = new FilhoFalso(roteiro)
    filhos.push(f)
    chamadas.push({ binario, args, env: ops.env })
    return f
  })
  const t = criar_transcritor({
    spawn,
    python: 'C:/py/python.exe',
    script: 'C:/app/ferramentas/tts/transcrever.py',
    site: 'C:/app/ferramentas/voz_local/site',
    modelo: 'C:/app/ferramentas/voz_local/whisper',
    ffmpeg: 'C:/app/ferramentas/ffmpeg.exe',
    pronto: extra.pronto ?? (() => true),
    ...(extra.timeout_ms !== undefined ? { timeout_ms: extra.timeout_ms } : {}),
  })
  return { t, spawn, filhos, chamadas }
}

describe('transcritor', () => {
  it('envia o caminho do WAV e recebe o texto', async () => {
    const { t, chamadas } = montar({ saida: JSON.stringify({ texto: 'Olá, mundo.' }), erro: 'carregando modelo...' })
    const r = await t.transcrever('C:/cenas/cena_1.wav')
    expect(r).toEqual({ estado: 'ok', texto: 'Olá, mundo.' })
    expect(chamadas).toHaveLength(1)
    expect(chamadas[0].binario).toBe('C:/py/python.exe')
    expect(chamadas[0].args).toEqual([
      'C:/app/ferramentas/tts/transcrever.py',
      'C:/app/ferramentas/voz_local/whisper',
      'C:/cenas/cena_1.wav',
      'C:/app/ferramentas/ffmpeg.exe',
    ])
    expect(chamadas[0].env?.GANGOY_VOZ_LOCAL_SITE).toBe('C:/app/ferramentas/voz_local/site')
    expect(chamadas[0].env?.CUDA_VISIBLE_DEVICES).toBe('')
  })

  it('abre um processo a cada chamada', async () => {
    const { t, spawn } = montar({ saida: '{"texto":"a"}' })
    await t.transcrever('a.wav')
    await t.transcrever('b.wav')
    expect(spawn).toHaveBeenCalledTimes(2)
  })

  it('sem o transcritor instalado, devolve "ausente" sem lançar erro e sem abrir processo', async () => {
    const { t, spawn } = montar({ saida: '{"texto":"x"}' }, { pronto: async () => false })
    await expect(t.transcrever('a.wav')).resolves.toEqual({ estado: 'ausente' })
    expect(spawn).not.toHaveBeenCalled()
  })

  it('o timeout encerra o processo', async () => {
    const { t, filhos } = montar({ mudo: true }, { timeout_ms: 20 })
    const r = await t.transcrever('a.wav')
    expect(r.estado).toBe('erro')
    expect(filhos[0].kill).toHaveBeenCalled()
    if (r.estado === 'erro') expect(r.mensagem).toMatch(/tempo/i)
  })

  it('o timeout padrão é de 2 minutos', () => {
    expect(TIMEOUT_PADRAO_MS).toBe(2 * 60 * 1000)
  })

  it('o abort encerra o processo', async () => {
    const { t, filhos } = montar({ mudo: true })
    const ctrl = new AbortController()
    const p = t.transcrever('a.wav', ctrl.signal)
    await new Promise((r) => setTimeout(r, 5))
    ctrl.abort()
    const r = await p
    expect(r.estado).toBe('erro')
    expect(filhos[0].kill).toHaveBeenCalled()
    if (r.estado === 'erro') expect(r.mensagem).toMatch(/cancelad/i)
  })

  it('um sinal já abortado não abre processo', async () => {
    const { t, spawn } = montar({ saida: '{"texto":"x"}' })
    const ctrl = new AbortController()
    ctrl.abort()
    const r = await t.transcrever('a.wav', ctrl.signal)
    expect(r.estado).toBe('erro')
    expect(spawn).not.toHaveBeenCalled()
  })

  it('exit diferente de 0 vira o estado de erro com o stderr', async () => {
    const { t } = montar({ erro: 'Traceback: boom', codigo: 1 })
    const r = await t.transcrever('a.wav')
    expect(r.estado).toBe('erro')
    if (r.estado === 'erro') expect(r.mensagem).toContain('boom')
  })

  it('JSON inválido vira o estado de erro', async () => {
    const { t } = montar({ saida: 'isto não é json' })
    const r = await t.transcrever('a.wav')
    expect(r.estado).toBe('erro')
    if (r.estado === 'erro') expect(r.mensagem).toMatch(/inválida/i)
  })

  it('JSON sem "texto" vira o estado de erro', async () => {
    const { t } = montar({ saida: '{"outro":1}' })
    expect((await t.transcrever('a.wav')).estado).toBe('erro')
  })

  describe('transcrever_segmentos (estudar-referencias D4)', () => {
    const corpo_ok = {
      texto: 'Olá. Tudo bem?',
      idioma: 'pt',
      segmentos: [{ inicio: 0, fim: 1.25, texto: 'Olá.' }, { inicio: 1.25, fim: 2.5, texto: 'Tudo bem?' }],
    }

    it('passa --segmentos e devolve texto, idioma e segmentos', async () => {
      const { t, chamadas } = montar({ saida: JSON.stringify(corpo_ok) })
      const r = await t.transcrever_segmentos('C:/ref/video.mp4', 10)
      expect(r).toEqual({ estado: 'ok', ...corpo_ok })
      expect(chamadas[0].args).toEqual([
        'C:/app/ferramentas/tts/transcrever.py',
        '--segmentos',
        'C:/app/ferramentas/voz_local/whisper',
        'C:/ref/video.mp4',
        'C:/app/ferramentas/ffmpeg.exe',
      ])
      expect(chamadas[0].env?.CUDA_VISIBLE_DEVICES).toBe('')
    })

    it('aceita lista de segmentos vazia (áudio sem fala)', async () => {
      const { t } = montar({ saida: JSON.stringify({ texto: '', idioma: 'en', segmentos: [] }) })
      expect(await t.transcrever_segmentos('a.wav', 3)).toEqual({ estado: 'ok', texto: '', idioma: 'en', segmentos: [] })
    })

    it('o transcrever simples continua sem --segmentos', async () => {
      const { t, chamadas } = montar({ saida: '{"texto":"x"}' })
      await t.transcrever('a.wav')
      expect(chamadas[0].args).not.toContain('--segmentos')
    })

    it.each([
      ['não é json', 'isto não é json'],
      ['sem segmentos', JSON.stringify({ texto: 'a', idioma: 'pt' })],
      ['sem idioma', JSON.stringify({ texto: 'a', segmentos: [] })],
      ['tempo não numérico', JSON.stringify({ texto: 'a', idioma: 'pt', segmentos: [{ inicio: '0', fim: 1, texto: 'a' }] })],
      ['fim antes do início', JSON.stringify({ texto: 'a', idioma: 'pt', segmentos: [{ inicio: 2, fim: 1, texto: 'a' }] })],
      ['tempo infinito', '{"texto":"a","idioma":"pt","segmentos":[{"inicio":0,"fim":1e999,"texto":"a"}]}'],
      ['texto do segmento ausente', JSON.stringify({ texto: 'a', idioma: 'pt', segmentos: [{ inicio: 0, fim: 1 }] })],
    ])('JSON inválido (%s) vira erro', async (_nome, saida) => {
      const { t } = montar({ saida })
      const r = await t.transcrever_segmentos('a.wav', 3)
      expect(r.estado).toBe('erro')
      if (r.estado === 'erro') expect(r.mensagem).toMatch(/inválida/i)
    })

    it('sem o transcritor instalado, devolve "ausente" sem abrir processo', async () => {
      const { t, spawn } = montar({ saida: '{}' }, { pronto: () => false })
      await expect(t.transcrever_segmentos('a.wav', 3)).resolves.toEqual({ estado: 'ausente' })
      expect(spawn).not.toHaveBeenCalled()
    })

    it('exit diferente de 0 vira erro com o stderr', async () => {
      const { t } = montar({ erro: 'Traceback: boom', codigo: 1 })
      const r = await t.transcrever_segmentos('a.wav', 3)
      expect(r.estado).toBe('erro')
      if (r.estado === 'erro') expect(r.mensagem).toContain('boom')
    })

    it('limite = max(base, 1,5 × duração)', () => {
      expect(limite_segmentos_ms(10)).toBe(TIMEOUT_PADRAO_MS)
      expect(limite_segmentos_ms(600)).toBe(900_000)
      expect(limite_segmentos_ms(0.1, 20)).toBe(150)
      expect(limite_segmentos_ms(0.001, 20)).toBe(20)
      expect(limite_segmentos_ms(Number.NaN)).toBe(TIMEOUT_PADRAO_MS)
    })

    it('o tempo limite cresce com a duração', async () => {
      vi.useFakeTimers()
      try {
        const { t, filhos } = montar({ mudo: true }, { timeout_ms: 20 })
        let fim: unknown = null
        const p = t.transcrever_segmentos('a.wav', 0.1).then((r) => { fim = r })
        await vi.advanceTimersByTimeAsync(100)
        expect(fim).toBeNull()
        expect(filhos[0].kill).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(60)
        await p
        expect(filhos[0].kill).toHaveBeenCalled()
        expect(fim).toMatchObject({ estado: 'erro' })
        if ((fim as { estado: string }).estado === 'erro') expect((fim as { mensagem: string }).mensagem).toMatch(/tempo/i)
      } finally {
        vi.useRealTimers()
      }
    })

    it('o abort encerra o processo', async () => {
      const { t, filhos } = montar({ mudo: true })
      const ctrl = new AbortController()
      const p = t.transcrever_segmentos('a.wav', 3, ctrl.signal)
      await new Promise((r) => setTimeout(r, 5))
      ctrl.abort()
      const r = await p
      expect(r.estado).toBe('erro')
      expect(filhos[0].kill).toHaveBeenCalled()
    })
  })

  it('falha ao abrir o processo vira o estado de erro', async () => {
    const { t, filhos } = montar({ mudo: true })
    const p = t.transcrever('a.wav')
    await new Promise((r) => setTimeout(r, 5))
    filhos[0].emit('error', new Error('ENOENT'))
    const r = await p
    expect(r.estado).toBe('erro')
  })
})
