// narracao-primeiro · 3.1 · `transcrever_palavras` (design D2): o script devolve {texto, palavras}
// com tempo por palavra. Spawn falso, sem Python nem whisper. Nunca lança.
import { describe, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import { criar_transcritor } from '../../../backend/voz/transcritor'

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

function montar(roteiro: Roteiro, pronto = true) {
  const chamadas: { args: string[] }[] = []
  const spawn = vi.fn((_b: string, args: string[]) => {
    chamadas.push({ args })
    return new FilhoFalso(roteiro)
  })
  const t = criar_transcritor({
    spawn, python: 'py', script: 'transcrever.py', site: 'site', modelo: 'whisper', ffmpeg: 'ffmpeg',
    pronto: () => pronto, timeout_ms: 30,
  })
  return { t, spawn, chamadas }
}

const corpo_ok = {
  texto: 'Em 1914 o arquiduk morreu',
  palavras: [
    { inicio: 0, fim: 0.3, texto: 'Em' },
    { inicio: 0.3, fim: 1.1, texto: '1914' },
    { inicio: 1.1, fim: 1.2, texto: 'o' },
  ],
}

describe('transcrever_palavras', () => {
  it('chama o script com --palavras e o idioma, e devolve {texto, palavras}', async () => {
    const { t, chamadas } = montar({ saida: JSON.stringify(corpo_ok) })
    const r = await t.transcrever_palavras('cena.wav', 'pt')
    expect(r).toEqual({ estado: 'ok', ...corpo_ok })
    expect(chamadas[0].args).toEqual(['transcrever.py', '--palavras', '--idioma', 'pt', 'whisper', 'cena.wav', 'ffmpeg'])
  })

  it('aceita lista de palavras vazia (áudio mudo)', async () => {
    const { t } = montar({ saida: JSON.stringify({ texto: '', palavras: [] }) })
    expect(await t.transcrever_palavras('a.wav', 'pt')).toEqual({ estado: 'ok', texto: '', palavras: [] })
  })

  it('palavras fora de ordem viram erro', async () => {
    const fora = { texto: 'a b', palavras: [{ inicio: 1, fim: 2, texto: 'a' }, { inicio: 0.5, fim: 0.9, texto: 'b' }] }
    const { t } = montar({ saida: JSON.stringify(fora) })
    const r = await t.transcrever_palavras('a.wav', 'pt')
    expect(r.estado).toBe('erro')
  })

  it('palavra com fim antes do início, tempo não numérico ou sem texto viram erro', async () => {
    for (const p of [{ inicio: 2, fim: 1, texto: 'a' }, { inicio: 'x', fim: 1, texto: 'a' }, { inicio: 0, fim: 1 }]) {
      const { t } = montar({ saida: JSON.stringify({ texto: 'a', palavras: [p] }) })
      expect((await t.transcrever_palavras('a.wav', 'pt')).estado).toBe('erro')
    }
  })

  it('JSON sem "palavras", JSON inválido e exit ≠ 0 viram erro sem lançar', async () => {
    for (const r of [{ saida: '{"texto":"x"}' }, { saida: 'não é json' }, { erro: 'Traceback: boom', codigo: 1 }]) {
      const { t } = montar(r)
      const res = await t.transcrever_palavras('a.wav', 'pt')
      expect(res.estado).toBe('erro')
    }
  })

  it('sem transcritor instalado devolve "ausente" sem abrir processo', async () => {
    const { t, spawn } = montar({ saida: JSON.stringify(corpo_ok) }, false)
    expect(await t.transcrever_palavras('a.wav', 'pt')).toEqual({ estado: 'ausente' })
    expect(spawn).not.toHaveBeenCalled()
  })

  it('timeout e abort viram erro', async () => {
    const { t } = montar({ mudo: true })
    expect((await t.transcrever_palavras('a.wav', 'pt')).estado).toBe('erro')
    const ctrl = new AbortController()
    ctrl.abort()
    const { t: t2 } = montar({ saida: JSON.stringify(corpo_ok) })
    expect((await t2.transcrever_palavras('a.wav', 'pt', ctrl.signal)).estado).toBe('erro')
  })
})
