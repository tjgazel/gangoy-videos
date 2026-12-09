// endurecer-app · 3.2 · Segurança ligada ao servidor e ao boot real (servidor-api, seguranca-local).
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { limpar_config_padrao } from '../../../backend/nucleo/config'
import { criar_servidor, iniciar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'

let dir_temp = ''
let instancia: InstanciaServidor | null = null
const token_original = process.env.GANGOY_TOKEN

beforeEach(() => {
  dir_temp = mkdtempSync(path.join(os.tmpdir(), 'gangoy-seg-'))
})

afterEach(async () => {
  vi.restoreAllMocks()
  if (instancia) await instancia.parar()
  instancia = null
  if (token_original === undefined) delete process.env.GANGOY_TOKEN
  else process.env.GANGOY_TOKEN = token_original
  limpar_config_padrao()
  rmSync(dir_temp, { recursive: true, force: true })
})

function url(inst: InstanciaServidor, rota: string): string {
  return `http://127.0.0.1:${inst.porta}${rota}`
}

describe('Segurança injetada', () => {
  it('com seguranca: /status sem token é 401 e com o token é 200', async () => {
    instancia = criar_servidor({
      caminho_banco: path.join(dir_temp, 'a.sqlite'),
      porta: 0,
      seguranca: { token: 'abc', origens: ['http://localhost:5173'] },
    })
    await instancia.iniciar()
    expect((await fetch(url(instancia, '/status'))).status).toBe(401)
    expect((await fetch(url(instancia, '/status'), { headers: { 'X-Gangoy-Token': 'abc' } })).status).toBe(200)
  })

  it('sem seguranca: não checa token e não manda headers CORS', async () => {
    instancia = criar_servidor({ caminho_banco: path.join(dir_temp, 'b.sqlite'), porta: 0 })
    await instancia.iniciar()
    const r = await fetch(url(instancia, '/status'), { headers: { Origin: 'http://localhost:5173' } })
    expect(r.status).toBe(200)
    expect(r.headers.get('access-control-allow-origin')).toBeNull()
  })
})

describe('Boot real sempre com token', () => {
  it('sem GANGOY_TOKEN: gera token de 64 hex, imprime e exige o token', async () => {
    delete process.env.GANGOY_TOKEN
    limpar_config_padrao()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    instancia = await iniciar_servidor({ porta: 0, caminho_banco: path.join(dir_temp, 'c.sqlite'), auto_iniciar_comfyui: false })
    expect((await fetch(url(instancia, '/status'))).status).toBe(401)
    const linha = log.mock.calls.map((c) => String(c[0])).find((l) => l.startsWith('[api] Token de sessão (dev): '))
    expect(linha).toBeDefined()
    const token = linha!.replace('[api] Token de sessão (dev): ', '')
    expect(token).toMatch(/^[0-9a-f]{64}$/)
    expect((await fetch(url(instancia, '/status'), { headers: { 'X-Gangoy-Token': token } })).status).toBe(200)
  })

  it('com GANGOY_TOKEN: aceita só ele e não imprime o token', async () => {
    process.env.GANGOY_TOKEN = 'token-do-ambiente'
    limpar_config_padrao()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    instancia = await iniciar_servidor({ porta: 0, caminho_banco: path.join(dir_temp, 'd.sqlite'), auto_iniciar_comfyui: false })
    expect((await fetch(url(instancia, '/status'), { headers: { 'X-Gangoy-Token': 'outro' } })).status).toBe(401)
    expect((await fetch(url(instancia, '/status'), { headers: { 'X-Gangoy-Token': 'token-do-ambiente' } })).status).toBe(200)
    expect(log.mock.calls.some((c) => String(c[0]).includes('Token de sessão'))).toBe(false)
  })
})
