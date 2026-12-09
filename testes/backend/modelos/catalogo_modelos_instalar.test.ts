// imagem-real-por-cena · 1.2 · Instalação de modelo com .part, sha256 e progresso.
// Servidor HTTP fake em 127.0.0.1; nenhum acesso à rede.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import {
  estado_modelo,
  instalar_modelo,
  pasta_modelo,
  type DepsModelos,
  type ModeloCatalogo,
  type ProgressoModelo,
} from '../../../backend/modelos/catalogo_modelos'

const CONTEUDO = Buffer.alloc(300 * 1024, 7)
const HASH = createHash('sha256').update(CONTEUDO).digest('hex')

let servidor: http.Server
let porta: number
let requisicoes: number
let status: number
let raiz: string

function modelo_com(sha256: string): ModeloCatalogo {
  return {
    id: 'ckpt_fake',
    nome: 'Fake',
    tipo: 'checkpoint',
    arquivo: 'fake.safetensors',
    url: `http://127.0.0.1:${porta}/fake.safetensors`,
    tamanho_bytes: CONTEUDO.length,
    sha256,
  }
}

function deps_de(modelo: ModeloCatalogo, extra: Partial<DepsModelos> = {}): DepsModelos {
  return { raiz, catalogo: [modelo], espaco_livre: async () => 1e12, intervalo_ms: 0, ...extra }
}

beforeEach(async () => {
  requisicoes = 0
  status = 200
  raiz = await mkdtemp(path.join(os.tmpdir(), 'instalar-modelo-'))
  servidor = http.createServer((_req, res) => {
    requisicoes++
    if (status !== 200) {
      res.writeHead(status)
      res.end('erro')
      return
    }
    res.writeHead(200, { 'content-length': CONTEUDO.length })
    const parte = CONTEUDO.length / 3
    res.write(CONTEUDO.subarray(0, parte))
    setTimeout(() => res.write(CONTEUDO.subarray(parte, parte * 2)), 20)
    setTimeout(() => res.end(CONTEUDO.subarray(parte * 2)), 40)
  })
  await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r))
  porta = (servidor.address() as { port: number }).port
})
afterEach(async () => {
  servidor.close()
  await rm(raiz, { recursive: true, force: true })
})

describe('instalar_modelo', () => {
  it('baixa, verifica e grava o arquivo final com bytes crescentes', async () => {
    const modelo = modelo_com(HASH)
    const eventos: ProgressoModelo[] = []
    const final = await instalar_modelo(modelo.id, deps_de(modelo), (p) => eventos.push(p))
    expect(final.fase).toBe('concluido')
    const destino = path.join(pasta_modelo(modelo, raiz), modelo.arquivo)
    expect((await readFile(destino)).equals(CONTEUDO)).toBe(true)
    expect(existsSync(`${destino}.part`)).toBe(false)
    const bytes = eventos.filter((e) => e.fase === 'baixando').map((e) => e.bytes ?? 0)
    expect(bytes.length).toBeGreaterThan(1)
    expect([...bytes].sort((a, b) => a - b)).toEqual(bytes)
    expect(eventos.some((e) => e.fase === 'verificando')).toBe(true)
    expect(eventos.at(-1)?.fase).toBe('concluido')
    expect(await estado_modelo(modelo.id, { raiz, catalogo: [modelo] })).toBe('instalado')
  })

  it('sha256 errado apaga o .part e termina em erro', async () => {
    const modelo = modelo_com('0'.repeat(64))
    const eventos: ProgressoModelo[] = []
    const final = await instalar_modelo(modelo.id, deps_de(modelo), (p) => eventos.push(p))
    expect(final.fase).toBe('erro')
    expect(final.erro).toMatch(/corrompido|sha256/)
    expect(eventos.at(-1)?.fase).toBe('erro')
    const destino = path.join(pasta_modelo(modelo, raiz), modelo.arquivo)
    expect(existsSync(`${destino}.part`)).toBe(false)
    expect(existsSync(destino)).toBe(false)
  })

  it('HTTP 500 termina em erro e o estado fica ausente', async () => {
    status = 500
    const modelo = modelo_com(HASH)
    const final = await instalar_modelo(modelo.id, deps_de(modelo))
    expect(final.fase).toBe('erro')
    expect(final.sugestao).toBeTruthy()
    expect(await estado_modelo(modelo.id, { raiz, catalogo: [modelo] })).toBe('ausente')
  })

  it('espaço livre insuficiente dá erro sem baixar', async () => {
    const modelo = modelo_com(HASH)
    const final = await instalar_modelo(modelo.id, deps_de(modelo, { espaco_livre: async () => 1000 }))
    expect(final.fase).toBe('erro')
    expect(final.erro).toMatch(/espaço/i)
    expect(requisicoes).toBe(0)
  })

  it('segunda chamada simultânea reusa a mesma promessa', async () => {
    const modelo = modelo_com(HASH)
    const a = instalar_modelo(modelo.id, deps_de(modelo))
    const b = instalar_modelo(modelo.id, deps_de(modelo))
    expect(b).toBe(a)
    expect((await a).fase).toBe('concluido')
    expect(requisicoes).toBe(1)
  })
})
