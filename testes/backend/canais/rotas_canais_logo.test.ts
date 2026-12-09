// estudio-base · 1.4 · D7 · Logo do canal (spec canais: "Marca do canal", logo). Servidor real com banco
// e workspace temporários; o tipo vem da assinatura dos bytes, não do Content-Type.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { definir_config } from '../../../backend/nucleo/banco'
import { CHAVE_CAMINHO } from '../../../backend/sistema/workspace'
import type { Canal } from '../../../compartilhado/contratos/canal'

let dir: string
let workspace: string
let inst: InstanciaServidor
let base: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-canais-logo-'))
  workspace = path.join(dir, 'ws')
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
  })
  definir_config(inst.banco, CHAVE_CAMINHO, workspace)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

function imagem(assinatura: number[], tamanho: number): Buffer {
  const b = Buffer.alloc(tamanho, 0x5a)
  Buffer.from(assinatura).copy(b, 0)
  return b
}
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const JPEG = [0xff, 0xd8, 0xff, 0xe0]
const GIF = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]

async function criar(nome: string): Promise<Canal> {
  const res = await fetch(`${base}/api/canais`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nome }),
  })
  expect(res.status).toBe(201)
  return ((await res.json()) as { canal: Canal }).canal
}

function enviar(id: string, bytes: Buffer, tipo = 'application/octet-stream'): Promise<Response> {
  return fetch(`${base}/api/canais/${id}/logo`, { method: 'PUT', headers: { 'Content-Type': tipo }, body: bytes })
}

describe('logo do canal', () => {
  it('PNG aceito e servido; JPEG troca o anterior', async () => {
    const canal = await criar('Canal Logo')
    expect((await fetch(`${base}/api/canais/${canal.id}/logo`)).status).toBe(404)

    const png = imagem(PNG, 50 * 1024)
    const res = await enviar(canal.id, png, 'image/png')
    expect(res.status).toBe(200)
    const { canal: c1 } = (await res.json()) as { canal: Canal }
    expect(c1.marca.logo).toBe(`canais/${canal.id}/logo.png`)

    const get = await fetch(`${base}/api/canais/${canal.id}/logo`)
    expect(get.status).toBe(200)
    expect(get.headers.get('content-type')).toContain('image/png')
    expect(Buffer.from(await get.arrayBuffer()).equals(png)).toBe(true)

    const jpg = imagem(JPEG, 10 * 1024)
    const res2 = await enviar(canal.id, jpg, 'image/png') // Content-Type mentiroso: vale a assinatura
    expect(res2.status).toBe(200)
    expect(((await res2.json()) as { canal: Canal }).canal.marca.logo).toBe(`canais/${canal.id}/logo.jpg`)
    expect(readdirSync(path.join(workspace, 'canais', canal.id))).toEqual(['logo.jpg'])
    const get2 = await fetch(`${base}/api/canais/${canal.id}/logo`)
    expect(get2.headers.get('content-type')).toContain('image/jpeg')
    expect(Buffer.from(await get2.arrayBuffer()).equals(jpg)).toBe(true)
  })

  it('WebP aceito pela assinatura RIFF....WEBP', async () => {
    const canal = await criar('Canal WebP')
    const webp = imagem([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50], 2048)
    const res = await enviar(canal.id, webp)
    expect(res.status).toBe(200)
    expect(((await res.json()) as { canal: Canal }).canal.marca.logo).toBe(`canais/${canal.id}/logo.webp`)
    const get = await fetch(`${base}/api/canais/${canal.id}/logo`)
    expect(get.headers.get('content-type')).toContain('image/webp')
  })

  it('GIF e PNG de 3 MB dão 400 e mantêm o anterior', async () => {
    const canal = await criar('Canal Recusa')
    const png = imagem(PNG, 50 * 1024)
    expect((await enviar(canal.id, png)).status).toBe(200)

    const gif = await enviar(canal.id, imagem(GIF, 1024), 'image/gif')
    expect(gif.status).toBe(400)
    const grande = await enviar(canal.id, imagem(PNG, 3 * 1024 * 1024), 'image/png')
    expect(grande.status).toBe(400)
    expect(JSON.stringify(await grande.json())).toContain('2 MB')

    const lido = ((await (await fetch(`${base}/api/canais/${canal.id}`)).json()) as { canal: Canal }).canal
    expect(lido.marca.logo).toBe(`canais/${canal.id}/logo.png`)
    const get = await fetch(`${base}/api/canais/${canal.id}/logo`)
    expect(Buffer.from(await get.arrayBuffer()).equals(png)).toBe(true)
  })

  it('canal inexistente dá 404; excluir o canal apaga a pasta', async () => {
    expect((await enviar('nao-existe', imagem(PNG, 100))).status).toBe(404)
    const canal = await criar('Canal Some')
    expect((await enviar(canal.id, imagem(PNG, 1024))).status).toBe(200)
    const pasta = path.join(workspace, 'canais', canal.id)
    expect(existsSync(pasta)).toBe(true)
    expect((await fetch(`${base}/api/canais/${canal.id}`, { method: 'DELETE' })).status).toBe(204)
    expect(existsSync(pasta)).toBe(false)
  })
})
