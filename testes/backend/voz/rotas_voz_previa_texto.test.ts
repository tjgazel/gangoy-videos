// voz-provedores · 1.6 · POST /api/vozes/previa com texto e arquivo temporário único
// (spec voz-tts — "Prévia de voz"). Workspace em pasta temporária e TTS falso que grava
// um WAV mínimo; nada de VoxCPM2, ffmpeg, rede ou banco real.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import type { PedidoSintese } from '../../../backend/voz/servico_tts'

const FRASE = 'Olá! Esta é a minha voz para contar a história.'
const ffmpeg_vedado = async (): Promise<void> => { throw new Error('ffmpeg não deve ser chamado') }

let falha = false
let atraso = 0
const pedidos: PedidoSintese[] = []
let dir = ''
let ws = ''
let inst: InstanciaServidor
let base = ''

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-previa-texto-app-'))
  ws = mkdtempSync(path.join(tmpdir(), 'gangoy-previa-texto-ws-'))
  inst = criar_servidor(path.join(dir, 'teste.sqlite'), 0, fonte_sistema, 'http://127.0.0.1:1', 'http://127.0.0.1:1', ffmpeg_vedado, {
    sintetizar: async (pedido: PedidoSintese) => {
      pedidos.push(pedido)
      if (atraso > 0) await new Promise((r) => setTimeout(r, atraso))
      // Grava antes de decidir a falha: o 422 também precisa apagar o arquivo parcial.
      writeFileSync(pedido.saida, Buffer.from(`RIFF-${pedido.voz}`))
      if (falha) return { ok: false, erro: 'Motor indisponível.', sugestao: 'Tente de novo.' }
      return { ok: true }
    },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const r = await fetch(`${base}/api/workspace`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caminho: ws }),
  })
  expect(r.status).toBe(200)
})

afterAll(() => {
  void inst?.parar()
  for (const d of [dir, ws]) {
    try { rmSync(d, { recursive: true, force: true }) } catch { /* já removido */ }
  }
})

const postar = (corpo: unknown) =>
  fetch(`${base}/api/vozes/previa`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })

// O arquivo some no evento `close` da resposta; o fetch pode resolver um pouco antes.
async function sumiu(caminho: string): Promise<boolean> {
  for (let i = 0; i < 40; i++) {
    if (!existsSync(caminho)) return true
    await new Promise((r) => setTimeout(r, 25))
  }
  return false
}

describe('POST /api/vozes/previa com texto', () => {
  it('texto customizado chega ao TTS', async () => {
    pedidos.length = 0
    falha = false
    const res = await postar({ voz: 'voxcpm/padrao-narrador_f', texto: 'Boa noite.' })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('audio/wav')
    expect(pedidos).toHaveLength(1)
    expect(pedidos[0].texto).toBe('Boa noite.')
    expect(pedidos[0].voz).toBe('voxcpm/padrao-narrador_f')
  })

  it('sem texto usa a frase fixa e o id qualificado chega sem prefixo', async () => {
    pedidos.length = 0
    falha = false
    const res = await postar({ voz: 'voxcpm/padrao-narrador_f' })
    expect(res.status).toBe(200)
    expect(pedidos).toHaveLength(1)
    expect(pedidos[0].texto).toBe(FRASE)
    expect(pedidos[0].voz).toBe('voxcpm/padrao-narrador_f')
  })

  it('texto acima de 300 caracteres: 400 sem chamar o TTS', async () => {
    pedidos.length = 0
    const res = await postar({ voz: 'voxcpm/padrao-narrador_f', texto: 'a'.repeat(301) })
    expect(res.status).toBe(400)
    const corpo = await res.json() as { erro: string; sugestao: string }
    expect(corpo.erro).toBeTruthy()
    expect(corpo.sugestao).toBeTruthy()
    expect(pedidos).toHaveLength(0)
  })

  it('texto vazio ou só espaços: 400 sem chamar o TTS', async () => {
    pedidos.length = 0
    for (const texto of ['', '   ', '\n\t ']) {
      const res = await postar({ voz: 'voxcpm/padrao-narrador_f', texto })
      expect(res.status).toBe(400)
      const corpo = await res.json() as { erro: string; sugestao: string }
      expect(corpo.erro).toBeTruthy()
      expect(corpo.sugestao).toBeTruthy()
    }
    expect(pedidos).toHaveLength(0)
  })

  it('arquivo temporário apagado ao terminar a resposta (sucesso)', async () => {
    pedidos.length = 0
    falha = false
    const res = await postar({ voz: 'voxcpm/padrao-narrador_f', texto: 'Boa noite.' })
    expect(res.status).toBe(200)
    await res.arrayBuffer()
    const saida = pedidos[0].saida
    expect(path.dirname(saida)).toBe(path.join(ws, '.tmp', 'previas'))
    expect(path.basename(saida)).toMatch(/^previa_[0-9a-f-]{36}\.wav$/)
    expect(await sumiu(saida)).toBe(true)
    expect(existsSync(path.join(ws, '.tmp', 'previa_voz.wav'))).toBe(false)
  })

  it('arquivo parcial apagado na falha da síntese (422)', async () => {
    pedidos.length = 0
    falha = true
    const res = await postar({ voz: 'voxcpm/padrao-narrador_f' })
    expect(res.status).toBe(422)
    const corpo = await res.json() as { erro: string; sugestao: string }
    expect(corpo.erro).toBeTruthy()
    expect(corpo.sugestao).toBeTruthy()
    expect(await sumiu(pedidos[0].saida)).toBe(true)
    falha = false
  })

  it('quatro prévias simultâneas gravam caminhos distintos e não se sobrescrevem', async () => {
    pedidos.length = 0
    falha = false
    atraso = 40
    const vozes = ['voxcpm/padrao-narrador_f', 'voxcpm/padrao-adulto_m1', 'voxcpm/padrao-adulto_f1', 'voxcpm/padrao-idoso_m']
    const respostas = await Promise.all(vozes.map((voz) => postar({ voz, texto: `Prévia ${voz}` })))
    atraso = 0
    for (const res of respostas) expect(res.status).toBe(200)
    const caminhos = pedidos.map((p) => p.saida)
    expect(caminhos).toHaveLength(4)
    expect(new Set(caminhos).size).toBe(4)
    // Cada resposta traz o áudio da própria voz: nenhuma sobrescreveu a outra.
    const corpos = await Promise.all(respostas.map((res) => res.arrayBuffer()))
    expect(corpos.map((c) => Buffer.from(c).toString())).toEqual(vozes.map((v) => `RIFF-${v}`))
    for (const caminho of caminhos) expect(await sumiu(caminho)).toBe(true)
  })
})
