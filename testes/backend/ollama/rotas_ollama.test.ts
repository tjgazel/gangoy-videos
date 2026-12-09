// projetos-e-cast · 4.1 · GET /api/ollama/modelos (D-8), com Ollama fake em porta efêmera:
//  - /api/tags com `zeta` e `alfa` → 200 com os modelos ordenados por nome
//  - Ollama ligado sem modelos → 200 com lista vazia
//  - sem servidor (porta fechada) → 503 com `erro` e `sugestao`
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'

function criar_ollama_fake(modelos: Array<{ name: string; size?: number }>): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.setHeader('Content-Type', 'application/json')
      if (req.url === '/api/tags') return void res.end(JSON.stringify({ models: modelos }))
      if (req.url === '/api/version') return void res.end(JSON.stringify({ version: '0.6.0' }))
      res.statusCode = 404
      res.end('{}')
    })
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })
    })
  })
}

const instancias: InstanciaServidor[] = []
const servidores: Server[] = []
const dirs: string[] = []

async function subir(url_ollama: string): Promise<string> {
  const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rotas-ollama-'))
  dirs.push(dir)
  const inst = criar_servidor({ caminho_banco: path.join(dir, 'teste.sqlite'), porta: 0, url_ollama })
  await inst.iniciar()
  instancias.push(inst)
  return `http://127.0.0.1:${inst.porta}`
}

let base_com_modelos: string
let base_vazio: string
let base_desligado: string

beforeAll(async () => {
  const com = await criar_ollama_fake([{ name: 'zeta', size: 20 }, { name: 'alfa', size: 10 }])
  const vazio = await criar_ollama_fake([])
  servidores.push(com.server, vazio.server)
  base_com_modelos = await subir(com.url)
  base_vazio = await subir(vazio.url)
  base_desligado = await subir('http://127.0.0.1:1')
})

afterAll(async () => {
  for (const i of instancias) await i.parar()
  for (const s of servidores) s.close()
  for (const d of dirs) rmSync(d, { recursive: true, force: true })
})

describe('GET /api/ollama/modelos', () => {
  it('devolve os modelos instalados ordenados por nome', async () => {
    const res = await fetch(`${base_com_modelos}/api/ollama/modelos`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      modelos: [
        { nome: 'alfa', tamanho_bytes: 10 },
        { nome: 'zeta', tamanho_bytes: 20 },
      ],
    })
  })

  it('Ollama ligado sem modelos → 200 com lista vazia', async () => {
    const res = await fetch(`${base_vazio}/api/ollama/modelos`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ modelos: [] })
  })

  it('Ollama desligado → 503 com erro e sugestao', async () => {
    const res = await fetch(`${base_desligado}/api/ollama/modelos`)
    expect(res.status).toBe(503)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toBe('O Ollama não está respondendo.')
    expect(corpo.sugestao).toContain('Ligue o Ollama')
  })
})
