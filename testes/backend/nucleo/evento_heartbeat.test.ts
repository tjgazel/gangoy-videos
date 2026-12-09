// executor-jobs · 1.4 · Heartbeat do SSE: `: ping` a cada 15 s, parado no close.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { criar_relogio_falso, type RelogioFalso } from '../../apoio/relogio_falso'

let dir: string
let inst: InstanciaServidor
let relogio: RelogioFalso

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-hb-'))
  relogio = criar_relogio_falso()
  inst = criar_servidor({ caminho_banco: path.join(dir, 'gangoy.sqlite'), porta: 0, relogio })
  await inst.iniciar()
})

afterAll(async () => {
  await inst.parar()
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {
    /* temporário */
  }
})

// Lê a stream até o texto acumulado satisfazer `pronto` (ou estourar o tempo).
async function ler_ate(
  leitor: ReadableStreamDefaultReader<Uint8Array>,
  acumulado: { texto: string },
  pronto: (t: string) => boolean,
): Promise<void> {
  const dec = new TextDecoder()
  const limite = Date.now() + 4000
  while (!pronto(acumulado.texto) && Date.now() < limite) {
    const { done, value } = await leitor.read()
    if (done) return
    acumulado.texto += dec.decode(value, { stream: true })
  }
}

describe('SSE: heartbeat', () => {
  it('cliente conectado recebe `: ping` após relogio.avancar(15000) e o intervalo para no close', async () => {
    const controle = new AbortController()
    const res = await fetch(`http://127.0.0.1:${inst.porta}/api/eventos`, { signal: controle.signal })
    const leitor = res.body!.getReader()
    const acc = { texto: '' }
    await ler_ate(leitor, acc, (t) => t.includes('event: conexao'))
    expect(acc.texto).not.toContain(': ping')

    await relogio.avancar(14999)
    expect(acc.texto).not.toContain(': ping')
    await relogio.avancar(1)
    await ler_ate(leitor, acc, (t) => t.includes(': ping\n\n'))
    expect(acc.texto).toContain(': ping\n\n')

    controle.abort()
    await leitor.read().catch(() => undefined)
    // Dá tempo ao servidor de processar o 'close' da conexão.
    await new Promise((r) => setTimeout(r, 100))
    // Sem conexão, avançar o relógio não deixa intervalos ativos para disparar.
    await relogio.avancar(60000)
    expect(relogio.intervalos_ativos()).toBe(0)
  })
})
