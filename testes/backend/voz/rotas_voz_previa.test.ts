// vozes-femininas · 3.1 · POST /api/vozes/previa (spec voz-tts — "Prévia de voz").
// Workspace em pasta temporária e TTS falso que grava um WAV mínimo (nunca o VoxCPM2 real).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import type { PedidoSintese } from '../../../backend/voz/servico_tts'

const FRASE = 'Olá! Esta é a minha voz para contar a história.'
const FRASE_EN = 'Hello! This is my voice for telling the story.'
const ffmpeg_vedado = async (): Promise<void> => { throw new Error('ffmpeg não deve ser chamado') }

let falha = false
const pedidos: PedidoSintese[] = []
let dir = ''
let ws = ''
let inst: InstanciaServidor
let base = ''

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-previa-app-'))
  ws = mkdtempSync(path.join(tmpdir(), 'gangoy-previa-ws-'))
  inst = criar_servidor(path.join(dir, 'teste.sqlite'), 0, fonte_sistema, 'http://127.0.0.1:1', 'http://127.0.0.1:1', ffmpeg_vedado, {
    sintetizar: async (pedido: PedidoSintese) => {
      pedidos.push(pedido)
      if (falha) return { ok: false, erro: 'Motor indisponível.', sugestao: 'Tente de novo.' }
      writeFileSync(pedido.saida, Buffer.from('RIFF-fake-wav'))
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

describe('POST /api/vozes/previa', () => {
  it('Prévia sintetizada: 200 audio/wav com a frase fixa e a voz pedida', async () => {
    pedidos.length = 0
    falha = false
    const res = await postar({ voz: 'voxcpm/padrao-narrador_f' })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('audio/wav')
    await res.arrayBuffer()
    expect(pedidos).toHaveLength(1)
    expect(pedidos[0].texto).toBe(FRASE)
    expect(pedidos[0].voz).toBe('voxcpm/padrao-narrador_f')
    const saida = pedidos[0].saida
    expect(path.dirname(saida)).toBe(path.join(ws, '.tmp', 'previas'))
    expect(path.basename(saida)).toMatch(/^previa_[0-9a-f-]{36}\.wav$/)
    expect(await sumiu(saida)).toBe(true)
  })

  it('voz padrão em inglês: a frase fixa sai em inglês', async () => {
    pedidos.length = 0
    falha = false
    inst.banco.prepare("INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, idioma, criada_em) VALUES ('padrao-en_crianca_m1', 'Curious Boy', 'desenhada', 'boy', 1, 'en', 1)").run()
    const res = await postar({ voz: 'voxcpm/padrao-en_crianca_m1' })
    expect(res.status).toBe(200)
    await res.arrayBuffer()
    expect(pedidos[0].texto).toBe(FRASE_EN)
  })

  it('Prévia com falha: 422 com erro e sugestao', async () => {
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

  it('voz vazia ou ausente: 400 com erro e sugestao', async () => {
    for (const corpo of [{ voz: '' }, {}]) {
      const res = await postar(corpo)
      expect(res.status).toBe(400)
      const j = await res.json() as { erro: string; sugestao: string }
      expect(j.erro).toBeTruthy()
      expect(j.sugestao).toBeTruthy()
    }
  })
})
