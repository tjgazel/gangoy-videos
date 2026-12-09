// vozes-gratis · 2.3 · Motor residente do VoxCPM2 (design D2). Spawn falso e
// relógio falso: sem Python, sem VoxCPM, sem GPU. O filho falso responde às
// linhas JSON do stdin conforme o modo configurado.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EventEmitter } from 'node:events'
import { criar_motor_voxcpm, type PedidoMotor } from '../../../backend/voz/motor_voxcpm'
import { ErroOperacional } from '../../../backend/nucleo/erros'

type Modo = 'ok' | 'falha_sintese' | 'json_invalido' | 'morre' | 'mudo'

class FilhoFalso extends EventEmitter {
  stdout = new EventEmitter()
  stderr = new EventEmitter()
  recebidos: Record<string, unknown>[] = []
  morto = false
  constructor(public modo: Modo) {
    super()
  }
  stdin = {
    on: () => this.stdin,
    end: () => undefined,
    write: (dado: string): boolean => {
      for (const linha of dado.split('\n').filter(Boolean)) {
        const cmd = JSON.parse(linha) as Record<string, unknown>
        this.recebidos.push(cmd)
        queueMicrotask(() => this.responder(cmd))
      }
      return true
    },
  }
  private emitir(obj: unknown): void { this.stdout.emit('data', Buffer.from(JSON.stringify(obj) + '\n')) }
  private responder(cmd: Record<string, unknown>): void {
    if (this.morto) return
    if (cmd.cmd === 'carregar') { this.emitir({ ok: true }); return }
    if (cmd.cmd !== 'sintetizar' || this.modo === 'mudo') return // mudo: carrega, mas não sintetiza nem cancela
    if (this.modo === 'ok') this.emitir({ id: cmd.id, ok: true, saida: cmd.saida, duracao_s: 2.5 })
    else if (this.modo === 'falha_sintese') this.emitir({ id: cmd.id, ok: false, erro: 'CUDA out of memory' })
    else if (this.modo === 'json_invalido') this.stdout.emit('data', Buffer.from('isto não é json\n'))
    else if (this.modo === 'morre') { this.stderr.emit('data', Buffer.from('Traceback: boom')); this.morrer(1) }
  }
  morrer(codigo: number | null): void {
    if (this.morto) return
    this.morto = true
    this.emit('exit', codigo)
    this.emit('close', codigo)
  }
  kill = vi.fn((): boolean => { queueMicrotask(() => this.morrer(null)); return true })
}

const pedido = (n: number): PedidoMotor => ({ texto: `Frase ${n}.`, descricao: 'Mulher jovem, voz clara', semente: 42, saida: `C:/tmp/cena_${n}.wav` })

function montar(modo: Modo = 'ok') {
  const filhos: FilhoFalso[] = []
  const chamadas: { binario: string; args: string[]; env?: NodeJS.ProcessEnv }[] = []
  const spawn = vi.fn((binario: string, args: string[], ops: { env?: NodeJS.ProcessEnv }) => {
    const f = new FilhoFalso(modo)
    filhos.push(f)
    chamadas.push({ binario, args, env: ops.env })
    return f
  })
  const motor = criar_motor_voxcpm({
    spawn,
    python: 'C:/app/ferramentas/python/python.exe',
    script: 'C:/app/ferramentas/tts/voxcpm_motor.py',
    site: 'C:/app/ferramentas/voz_local/site',
    modelo: 'C:/app/ferramentas/voz_local/modelo',
  })
  return { motor, spawn, filhos, chamadas }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('vozes-gratis 2.3 · motor residente do VoxCPM2', () => {
  it('sobe uma vez para 3 sínteses e carrega o modelo antes', async () => {
    const { motor, spawn, filhos } = montar()
    const r = await Promise.all([1, 2, 3].map((n) => motor.sintetizar(pedido(n), '1')))
    expect(spawn).toHaveBeenCalledTimes(1)
    expect(r.map((x) => x.saida)).toEqual(['C:/tmp/cena_1.wav', 'C:/tmp/cena_2.wav', 'C:/tmp/cena_3.wav'])
    expect(r[0].duracao_s).toBe(2.5)
    const cmds = filhos[0].recebidos
    expect(cmds[0]).toEqual({ cmd: 'carregar', modelo: 'C:/app/ferramentas/voz_local/modelo' })
    expect(cmds.slice(1).map((c) => c.cmd)).toEqual(['sintetizar', 'sintetizar', 'sintetizar'])
    expect(new Set(cmds.slice(1).map((c) => c.id)).size).toBe(3)
    expect(cmds[1]).toMatchObject({ texto: 'Frase 1.', descricao: 'Mulher jovem, voz clara', semente: 42, saida: 'C:/tmp/cena_1.wav' })
  })

  it('o env do spawn isola a GPU e aponta a pasta de pacotes', async () => {
    const { motor, chamadas } = montar()
    await motor.sintetizar(pedido(1), '1')
    expect(chamadas[0].binario).toBe('C:/app/ferramentas/python/python.exe')
    expect(chamadas[0].args).toContain('C:/app/ferramentas/tts/voxcpm_motor.py')
    expect(chamadas[0].env?.CUDA_VISIBLE_DEVICES).toBe('1')
    expect(chamadas[0].env?.GANGOY_VOZ_LOCAL_SITE).toBe('C:/app/ferramentas/voz_local/site')
    expect(chamadas[0].env?.PYTHONUTF8).toBe('1')
  })

  it('trocar de GPU encerra o motor e sobe de novo na outra', async () => {
    const { motor, spawn, filhos, chamadas } = montar()
    await motor.sintetizar(pedido(1), '1')
    await motor.sintetizar(pedido(2), '1')
    await motor.sintetizar(pedido(3), '0')
    expect(spawn).toHaveBeenCalledTimes(2)
    expect(filhos[0].kill).toHaveBeenCalled()
    expect(chamadas[1].env?.CUDA_VISIBLE_DEVICES).toBe('0')
  })

  it('encerra o motor depois de 10 minutos ocioso', async () => {
    const { motor, filhos } = montar()
    await motor.sintetizar(pedido(1), '1')
    await vi.advanceTimersByTimeAsync(9 * 60 * 1000)
    expect(filhos[0].kill).not.toHaveBeenCalled()
    expect(motor.ativo()).toBe(true)
    await vi.advanceTimersByTimeAsync(60 * 1000 + 1)
    expect(filhos[0].kill).toHaveBeenCalled()
    expect(motor.ativo()).toBe(false)
  })

  it('cancelar manda o comando e mata o processo se ele não responder em 5 s', async () => {
    const { motor, filhos } = montar('mudo')
    const p = motor.sintetizar(pedido(1), '1')
    const capturado = p.catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(0)
    const cancelando = motor.cancelar()
    await vi.advanceTimersByTimeAsync(0)
    expect(filhos[0].recebidos.at(-1)).toEqual({ cmd: 'cancelar' })
    await vi.advanceTimersByTimeAsync(4900)
    expect(filhos[0].kill).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    expect(filhos[0].kill).toHaveBeenCalled()
    await cancelando
    const erro = await capturado
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).mensagem).toMatch(/cancelad/i)
  })

  it('a cena estoura o tempo de 5 minutos e vira erro em pt-BR', async () => {
    const { motor, filhos } = montar('mudo')
    const p = motor.sintetizar(pedido(1), '1').catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000 + 1)
    const erro = await p
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).mensagem).toMatch(/tempo/i)
    expect(filhos[0].kill).toHaveBeenCalled()
  })

  it.each([
    ['falha_sintese', /CUDA out of memory/],
    ['json_invalido', /resposta inválida/i],
    ['morre', /encerrou/i],
  ] as const)('a falha (%s) vira ErroOperacional em pt-BR', async (modo, padrao) => {
    const { motor } = montar(modo)
    const erro = await motor.sintetizar(pedido(1), '1').catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).mensagem).toMatch(/motor de voz local/i)
    expect((erro as ErroOperacional).mensagem).toMatch(padrao)
    expect((erro as ErroOperacional).sugestao).toBeTruthy()
  })

  it('encerrar() mata o motor ativo (app fechando)', async () => {
    const { motor, filhos } = montar()
    await motor.sintetizar(pedido(1), '1')
    motor.encerrar()
    expect(filhos[0].kill).toHaveBeenCalled()
    expect(motor.ativo()).toBe(false)
  })
})
