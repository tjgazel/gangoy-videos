// F0 · T-1 · Smoke do servidor (C-1, lado [T]):
//  - GET /status responde ok com nome e versão
//  - GET /api/tema devolve o padrão 'escuro'
//  - PUT /api/tema persiste no SQLite (sobrevive a um novo acesso ao banco, simulando reinício)
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import type { DatabaseSync } from 'node:sqlite'
import { criar_servidor } from '../../../backend/nucleo/servidor'
import { abrir_banco, obter_config } from '../../../backend/nucleo/banco'

let dir_temp: string
let arquivo_banco: string
let servidor: Server | null = null
let base: string

beforeAll(async () => {
  // Banco em diretório temporário: o teste não pode poluir o workspace real.
  dir_temp = mkdtempSync(path.join(tmpdir(), 'gangoy-test-'))
  arquivo_banco = path.join(dir_temp, 'gangoy.sqlite')
  const inst = criar_servidor(arquivo_banco, 0)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  servidor = inst.servidor
})

afterAll(() => {
  if (servidor) servidor.close(() => undefined)
  try {
    rmSync(dir_temp, { recursive: true, force: true })
  } catch {
    /* diretório temporário; pode já ter sido removido */
  }
})

describe('F0 T-1 — servidor e tema (C-1)', () => {
  it('GET /status responde ok com nome e versão', async () => {
    const res = await fetch(`${base}/status`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { ok: boolean; nome: string; versao: string }
    expect(corpo.ok).toBe(true)
    expect(corpo.nome).toBe('Gangoy Vídeos')
    expect(corpo.versao).toBeTruthy()
  })

  it("GET /api/tema devolve 'escuro' como padrão", async () => {
    const res = await fetch(`${base}/api/tema`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { tema: string }
    expect(corpo.tema).toBe('escuro')
  })

  it('PUT /api/tema persiste no banco (sobrevive a novo acesso, simulando reinício)', async () => {
    const res = await fetch(`${base}/api/tema`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tema: 'escuro' }),
    })
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { tema: string }
    expect(corpo.tema).toBe('escuro')

    // Simula "reabrir o app": abre novamente o MESMO arquivo e lê direto
    const banco2: DatabaseSync = abrir_banco(arquivo_banco)
    try {
      expect(obter_config(banco2, 'tema')).toBe('escuro')
    } finally {
      banco2.close()
    }
  })

  it('PUT /api/tema com valor inválido retorna 400 com mensagem em pt-BR', async () => {
    const res = await fetch(`${base}/api/tema`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tema: 'chamada-do-sol' }),
    })
    expect(res.status).toBe(400)
    const corpo = (await res.json()) as { erro: string }
    expect(corpo.erro).toBeTruthy()
  })
})
