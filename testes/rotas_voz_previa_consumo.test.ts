// Prévias pagas entram no consumo: POST /api/vozes/previa com voz ElevenLabs concluída grava
// uma linha em `consumo_voz_previa` (créditos = caracteres); Kokoro e falha não gravam.
// Cliente ElevenLabs, ffmpeg e TTS falsos, cifra falsa e chave fictícia: nada vai à rede.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../backend/servidor'
import { fonte_sistema } from '../backend/modulos/perfil_recursos'
import { cifra_falsa } from '../backend/modulos/segredos'
import type { ClienteHttp } from '../backend/modulos/elevenlabs'
import type { PedidoSintese } from '../backend/modulos/servico_tts'

let falha_eleven = false
let dir = ''
let ws = ''
let inst: InstanciaServidor
let base = ''

const cliente_falso: ClienteHttp = async () => ({
  ok: !falha_eleven,
  status: falha_eleven ? 500 : 200,
  json: async () => ({}),
  arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
})

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-previa-consumo-app-'))
  ws = mkdtempSync(path.join(tmpdir(), 'gangoy-previa-consumo-ws-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    deps_voz: {
      listar_vozes: async () => [],
      sintetizar: async (pedido: PedidoSintese) => {
        writeFileSync(pedido.saida, Buffer.from('RIFF-kokoro'))
        return { ok: true }
      },
      cliente_eleven: cliente_falso,
      ffmpeg: async (args: string[]) => { writeFileSync(args[args.length - 1], 'RIFF-eleven') },
    },
    cifra_segredos: cifra_falsa(),
    env_provedores: { ELEVENLABS_API_KEY: 'chave-ficticia' },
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

afterAll(async () => {
  await inst?.parar()
  for (const d of [dir, ws]) {
    try { rmSync(d, { recursive: true, force: true }) } catch { /* já removido */ }
  }
})

beforeEach(() => {
  falha_eleven = false
  inst.banco.prepare('DELETE FROM consumo_voz_previa').run()
})

const postar = (corpo: unknown) =>
  fetch(`${base}/api/vozes/previa`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })

const linhas = () =>
  inst.banco.prepare('SELECT provedor, modelo, caracteres, creditos, criado_em FROM consumo_voz_previa').all() as {
    provedor: string; modelo: string; caracteres: number; creditos: number; criado_em: number
  }[]

describe('POST /api/vozes/previa — consumo das prévias', () => {
  it('prévia ElevenLabs concluída grava uma linha com créditos = caracteres', async () => {
    const texto = 'Teste da voz paga.'
    const res = await postar({ voz: 'eleven/abc123', texto })
    expect(res.status).toBe(200)
    await res.arrayBuffer()
    const l = linhas()
    expect(l).toHaveLength(1)
    expect(l[0]).toMatchObject({ provedor: 'eleven', modelo: 'eleven_multilingual_v2', caracteres: texto.length, creditos: texto.length })
    expect(l[0].criado_em).toBeGreaterThan(0)
  })

  it('prévia Kokoro não grava', async () => {
    const res = await postar({ voz: 'pf_dora', texto: 'Voz local.' })
    expect(res.status).toBe(200)
    await res.arrayBuffer()
    expect(linhas()).toHaveLength(0)
  })

  it('prévia ElevenLabs com falha não grava', async () => {
    falha_eleven = true
    const res = await postar({ voz: 'eleven/abc123', texto: 'Vai falhar.' })
    expect(res.status).toBe(422)
    expect(linhas()).toHaveLength(0)
  })
})
