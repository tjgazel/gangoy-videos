// F3 · T-2 · Serviço de TTS (Kokoro-TTS): testa o serviço com funções
// injetadas (padrão F2 job_exportar). O fake de síntese grava um WAV de bytes
// na saída; os de vozes devolvem listas. Sem processo Python, sem mock de fs
// além do diretório temporário.
import { afterAll, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import {
  chamar_python_com,
  listar_vozes,
  sintetizar,
  type FuncaoListarVozes,
  type FuncaoSintetizar,
  type PedidoSintese,
} from '../backend/modulos/servico_tts'
import { componentes_da_voz } from '../backend/modulos/vozes_derivadas'

const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-f3-tts-'))

afterAll(() => {
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* já removido */ }
})

describe('F3 T-2 — servico_tts', () => {
  it('sintese_bem_sucedida: o fake grava o WAV e a resposta traz caminho ok', async () => {
    const pasta = path.join(dir, 'cena_1')
    mkdirSync(pasta, { recursive: true })
    const saida = path.join(pasta, 'audio.wav')

    const fake: FuncaoSintetizar = (pedido) => {
      // Simula o Python escrevendo o WAV na saída pedida.
      writeFileSync(pedido.saida, Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(12)]))
      return Promise.resolve({ ok: true })
    }

    const pedido: PedidoSintese = { texto: 'Olá, mundo.', voz: 'pf_dora', saida, pesos: path.join(dir, 'pesos') }
    const res = await sintetizar(pedido, fake)

    expect(res.ok).toBe(true)
    expect(res.caminho).toBe(saida)
    expect(existsSync(saida)).toBe(true)
  })

  it('motor_ausente: síntese falha com erro e sugestão em pt-BR', async () => {
    const fake: FuncaoSintetizar = () =>
      Promise.resolve({ ok: false, erro: 'Sem pesos do modelo.', sugestao: 'Baixe os pesos.' })

    const res = await sintetizar(
      { texto: 'x', voz: 'pf_dora', saida: path.join(dir, 'cena_1', 'audio.wav'), pesos: 'p' },
      fake,
    )

    expect(res.ok).toBe(false)
    expect(res.caminho).toBe(null)
    expect(res.erro).toBeTruthy()
    expect(res.sugestao).toBe('Baixe os pesos.')
  })

  it('vozes_motor_presente: devolve as vozes com seus ids', async () => {
    const fake: FuncaoListarVozes = () =>
      Promise.resolve([
        { id: 'pf_dora', nome: 'Dora (feminina, pt-BR)' },
        { id: 'pm_alex', nome: 'Alex (masculina, pt-BR)' },
      ])

    const vozes = await listar_vozes(fake)
    // vozes do motor primeiro; as derivadas por idade (vozes-por-idade) vêm depois
    expect(vozes.map((v) => v.id).slice(0, 2)).toEqual(['pf_dora', 'pm_alex'])
    expect(vozes.slice(0, 2).every((v) => v.faixa_etaria === 'adulto')).toBe(true)
  })

  it('vozes_motor_ausente: devolve lista vazia', async () => {
    const fake: FuncaoListarVozes = () => Promise.resolve([])
    expect(await listar_vozes(fake)).toEqual([])
  })

  it('Catálogo só com componentes presentes: inclui a derivada com componentes no motor', async () => {
    const fake: FuncaoListarVozes = () =>
      Promise.resolve([
        { id: 'pf_dora', nome: 'Dora (feminina, pt-BR)' },
        { id: 'if_sara', nome: 'Sara (italiana)' },
      ])

    const vozes = await listar_vozes(fake)
    const derivada = vozes.find((v) => v.id === 'pf_dora:60+if_sara:40')
    expect(derivada).toBeDefined()
    expect(derivada?.nome).toBe('Dora Sara')
    expect(derivada?.genero).toBe('feminino')
    expect(vozes.some((v) => v.id === 'pf_dora:60+af_heart:40')).toBe(false)
  })

  it('motor ausente: a listagem continua vazia, sem voz derivada', async () => {
    const fake: FuncaoListarVozes = () => Promise.resolve([])
    expect(await listar_vozes(fake)).toEqual([])
  })

  it('componentes_da_voz: separa id:peso+id:peso em nomes e devolve id simples como [id]', () => {
    expect(componentes_da_voz('pf_dora:60+if_sara:40')).toEqual(['pf_dora', 'if_sara'])
    expect(componentes_da_voz('pf_dora')).toEqual(['pf_dora'])
  })

  it('listar_vozes_nunca_lanca: rejeição do fake vira lista vazia', async () => {
    const fake: FuncaoListarVozes = () => Promise.reject(new Error('boom'))
    const vozes = await listar_vozes(fake)
    expect(vozes).toEqual([])
  })
})

describe('corrigir-lora-shutdown T-3.1 — EPIPE no stdin do TTS', () => {
  it('stdin emite EPIPE depois do write: a promessa resolve ok:false sem exceção não capturada', async () => {
    // Filho fake estrutural: o write agenda um EPIPE e um close(1) — o
    // Python morreu antes de ler a stdin (decisão D-3).
    const filho_base = new EventEmitter()
    const stdin_fake = new EventEmitter()
    const falso = {
      stdin: Object.assign(stdin_fake, {
        write: (_dado: string) => {
          setImmediate(() => {
            stdin_fake.emit('error', new Error('EPIPE'))
            filho_base.emit('close', 1)
          })
          return true
        },
        end: () => { /* no-op no fake */ },
      }),
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
      on: (ev: string, fn: (...args: any[]) => void) => filho_base.on(ev, fn),
      kill: () => true, // no-op: o close já resolve a promessa
    }

    // Qualquer 'error' sem handler vira uncaughtException: capturamos para
    // provar que nada escapou.
    const uncaught: unknown[] = []
    const ao_erro = (e: unknown) => { uncaught.push(e) }
    process.on('uncaughtException', ao_erro)
    try {
      const promessa = chamar_python_com('python.exe', { acao: 'sintetizar' }, () => falso)
      // O handler de error na stdin é registrado de forma síncrona no executor:
      // sem ele, o EPIPE lançado no emit vira exceção não capturada.
      expect(stdin_fake.listenerCount('error')).toBeGreaterThan(0)
      const res = await promessa
      expect(res.ok).toBe(false)
      expect(res.sugestao).toBeTruthy()
    } finally {
      process.off('uncaughtException', ao_erro)
    }
    expect(uncaught).toHaveLength(0)
  })
})

describe('executor-jobs · verificação na tela — acentuação da ponte Python', () => {
  it('spawn do Python força UTF-8 (PYTHONUTF8 e PYTHONIOENCODING) para mensagens em pt-BR', async () => {
    let ops_recebidas: Record<string, unknown> | undefined
    const filho_base = new EventEmitter()
    const falso = {
      stdin: Object.assign(new EventEmitter(), {
        write: (_dado: string) => { setImmediate(() => filho_base.emit('close', 0)); return true },
        end: () => { /* no-op */ },
      }),
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
      on: (ev: string, fn: (...args: any[]) => void) => filho_base.on(ev, fn),
      kill: () => true,
    }
    await chamar_python_com('python.exe', { acao: 'listar_vozes' }, (_b, _a, ops) => {
      ops_recebidas = ops as Record<string, unknown>
      return falso as never
    })
    const env = ops_recebidas?.env as Record<string, string> | undefined
    expect(env?.PYTHONUTF8).toBe('1')
    expect(env?.PYTHONIOENCODING).toBe('utf-8')
  })
})
