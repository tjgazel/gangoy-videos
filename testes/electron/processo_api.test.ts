// endurecer-app · 5.3 · Subir e parar a API pelo main (D9, D10).
// Filho falso (EventEmitter) no lugar do UtilityProcess e timers falsos do vitest.
import { EventEmitter } from 'node:events'
import { createRequire } from 'node:module'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { utilityProcess } from 'electron'
import { parar_api, subir_api, deve_reiniciar, type FilhoApi, type ForkApi } from '../../electron/main/processo_api'

// Só tipos: garante que o main (5.5) pode injetar `utilityProcess.fork` sem adaptador.
export type _ForkRealCompativel = typeof utilityProcess.fork extends ForkApi ? true : never
const _fork_real_compativel: _ForkRealCompativel = true
void _fork_real_compativel

class FilhoFalso extends EventEmitter implements FilhoApi {
  enviadas: unknown[] = []
  kill = vi.fn(() => {
    this.emit('exit', 1)
    return true
  })
  postMessage(m: unknown): void {
    this.enviadas.push(m)
  }
}

function fork_falso() {
  const filho = new FilhoFalso()
  const fork = vi.fn(() => filho)
  return { filho, fork }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('subir_api', () => {
  it('resolve com o filho quando ele envia pronta e repassa caminho, env e cwd ao fork', async () => {
    const { filho, fork } = fork_falso()
    const env = { GANGOY_TOKEN: 'abc' }
    const subida = subir_api({ fork, caminho: '/app/out/main/api.js', env, cwd: '/app' })
    filho.emit('message', { tipo: 'pronta' })
    await expect(subida).resolves.toBe(filho)
    expect(fork).toHaveBeenCalledTimes(1)
    const [caminho, args, opcoes] = fork.mock.calls[0] as unknown as [string, string[], Record<string, unknown>]
    expect(caminho).toBe('/app/out/main/api.js')
    expect(args).toEqual([])
    expect(opcoes).toMatchObject({ env, cwd: '/app' })
  })

  it('rejeita com a mensagem da API quando ela envia erro', async () => {
    const { filho, fork } = fork_falso()
    const subida = subir_api({ fork, caminho: 'api.js', env: {}, cwd: '.' })
    filho.emit('message', { tipo: 'erro', mensagem: 'Porta 8787 em uso.' })
    await expect(subida).rejects.toThrow('Porta 8787 em uso.')
  })

  it('rejeita em pt-BR e mata o filho quando ele não responde no prazo', async () => {
    const { filho, fork } = fork_falso()
    const subida = subir_api({ fork, caminho: 'api.js', env: {}, cwd: '.', timeout_ms: 20000 })
    const verificacao = expect(subida).rejects.toThrow('A API não respondeu em 20 s.')
    await vi.advanceTimersByTimeAsync(20000)
    await verificacao
    expect(filho.kill).toHaveBeenCalled()
  })

  it('rejeita quando o filho sai antes de ficar pronto', async () => {
    const { filho, fork } = fork_falso()
    const subida = subir_api({ fork, caminho: 'api.js', env: {}, cwd: '.' })
    filho.emit('exit', 3)
    await expect(subida).rejects.toThrow('A API encerrou antes de ficar pronta (código 3).')
  })
})

describe('parar_api', () => {
  it('parada limpa: envia parar, espera o exit e não chama kill', async () => {
    const filho = new FilhoFalso()
    const parada = parar_api(filho)
    expect(filho.enviadas).toEqual([{ tipo: 'parar' }])
    filho.emit('exit', 0)
    await expect(parada).resolves.toBeUndefined()
    expect(filho.kill).not.toHaveBeenCalled()
  })

  it('API travada: chama kill depois do prazo e termina', async () => {
    const filho = new FilhoFalso()
    const parada = parar_api(filho, { espera_ms: 10000 })
    await vi.advanceTimersByTimeAsync(9999)
    expect(filho.kill).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await expect(parada).resolves.toBeUndefined()
    expect(filho.kill).toHaveBeenCalledTimes(1)
  })
})

describe('Supervisor reinicia com 75', () => {
  async function subir_pronta(extra: Record<string, unknown> = {}) {
    const filhos: FilhoFalso[] = []
    const fork = vi.fn(() => {
      const f = new FilhoFalso()
      filhos.push(f)
      queueMicrotask(() => f.emit('message', { tipo: 'pronta' }))
      return f
    })
    const env = { GANGOY_TOKEN: 'abc' }
    await subir_api({ fork, caminho: 'api.js', env, cwd: '/app', ...extra })
    return { filhos, fork, env }
  }

  it('saída 75 sobe novo fork com o mesmo env e cwd', async () => {
    const reiniciou = vi.fn()
    const { filhos, fork, env } = await subir_pronta({ ao_reiniciar: reiniciou })
    filhos[0].emit('exit', 75)
    await vi.advanceTimersByTimeAsync(0)
    expect(fork).toHaveBeenCalledTimes(2)
    expect((fork.mock.calls[1] as unknown as unknown[])[2]).toMatchObject({ env, cwd: '/app' })
    expect(reiniciou).toHaveBeenCalledWith(filhos[1])
  })

  it('saída 1 não sobe novo fork', async () => {
    const { filhos, fork } = await subir_pronta()
    filhos[0].emit('exit', 1)
    await vi.advanceTimersByTimeAsync(0)
    expect(fork).toHaveBeenCalledTimes(1)
  })

  it('dois 75 seguidos em menos de 2 s reiniciam só uma vez', async () => {
    const { filhos, fork } = await subir_pronta()
    filhos[0].emit('exit', 75)
    await vi.advanceTimersByTimeAsync(500)
    filhos[1].emit('exit', 75)
    await vi.advanceTimersByTimeAsync(0)
    expect(fork).toHaveBeenCalledTimes(2)
  })

  it('deve_reiniciar: só 75, respeitando 2 s', () => {
    expect(deve_reiniciar(75, undefined, 1000)).toBe(true)
    expect(deve_reiniciar(1, undefined, 1000)).toBe(false)
    expect(deve_reiniciar(75, 1000, 2999)).toBe(false)
    expect(deve_reiniciar(75, 1000, 3000)).toBe(true)
  })
})

describe('electron/scripts/reinicio_api.cjs (dev.cjs)', () => {
  const { deve_reiniciar: dev } = createRequire(import.meta.url)('../../electron/scripts/reinicio_api.cjs')
  it('mesma decisão: só 75 e no máximo um a cada 2 s', () => {
    expect(dev(75, undefined, 5000)).toBe(true)
    expect(dev(0, undefined, 5000)).toBe(false)
    expect(dev(1, undefined, 5000)).toBe(false)
    expect(dev(75, 4000, 5000)).toBe(false)
    expect(dev(75, 3000, 5000)).toBe(true)
  })
})
