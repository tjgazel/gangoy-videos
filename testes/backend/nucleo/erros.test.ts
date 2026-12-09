// estabilizar-base · 3.1 · ErroOperacional + tratar_erro (servidor-api).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import express from 'express'
import type { Server } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { ErroOperacional, tratar_erro } from '../../../backend/nucleo/erros'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'

let servidor_mini: Server
let base_mini: string
let dir_app: string
let inst: InstanciaServidor
let base: string

beforeAll(async () => {
  const app = express()
  app.get('/inesperado', () => {
    throw new Error('x')
  })
  app.get('/operacional', () => {
    throw new ErroOperacional('m', 's', 422, { faltantes: [2] })
  })
  app.use(tratar_erro)
  await new Promise<void>((resolve) => {
    servidor_mini = app.listen(0, '127.0.0.1', () => resolve())
  })
  base_mini = `http://127.0.0.1:${(servidor_mini.address() as { port: number }).port}`

  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-erros-'))
  inst = criar_servidor(path.join(dir_app, 'gangoy.sqlite'), 0)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterAll(() => {
  servidor_mini.close()
  void inst.parar()
  try {
    rmSync(dir_app, { recursive: true, force: true })
  } catch {
    /* temporário */
  }
})

describe('tratar_erro', () => {
  it('exceção inesperada vira 500 em JSON sem stack', async () => {
    const espiao = vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await fetch(`${base_mini}/inesperado`)
    expect(r.status).toBe(500)
    const corpo = await r.json()
    expect(corpo).toEqual({
      erro: 'Erro interno no servidor.',
      sugestao: 'Tente de novo; se persistir, veja o log da API.',
    })
    expect(JSON.stringify(corpo)).not.toContain('stack')
    espiao.mockRestore()
  })

  it('erro operacional mantém status, sugestão e extras', async () => {
    const r = await fetch(`${base_mini}/operacional`)
    expect(r.status).toBe(422)
    expect(await r.json()).toEqual({ erro: 'm', sugestao: 's', faltantes: [2] })
  })

  it('corpo JSON malformado devolve 400 em JSON', async () => {
    const r = await fetch(`${base}/api/projetos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{x',
    })
    expect(r.status).toBe(400)
    expect(await r.json()).toEqual({ erro: 'JSON inválido.' })
  })

  it('corpo inválido devolve problemas', async () => {
    const r = await fetch(`${base}/api/projetos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ titulo: 'a' }),
    })
    expect(r.status).toBe(400)
    const corpo = (await r.json()) as { problemas?: unknown }
    expect(Array.isArray(corpo.problemas)).toBe(true)
  })
})
