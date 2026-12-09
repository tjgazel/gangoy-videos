// migrar-workspace · 3.3 (D5, D6) · Rotas mover e abrir via HTTP (com `reiniciar` espiado).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Server } from 'node:http'
import type { DatabaseSync } from 'node:sqlite'
import { criar_servidor } from '../../../backend/nucleo/servidor'
import { abrir_banco, definir_config } from '../../../backend/nucleo/banco'
import { ler_ponteiro } from '../../../backend/sistema/ponteiro_workspace'

const TOKEN = 'b'.repeat(64)

let raiz: string
let origem: string
let dir_dados: string
let inst: ReturnType<typeof criar_servidor>
let servidor: Server
let base: string
let reinicios: number
let banco_api: DatabaseSync

beforeEach(async () => {
  raiz = mkdtempSync(path.join(tmpdir(), 'gangoy-troca-'))
  origem = path.join(raiz, 'origem')
  dir_dados = path.join(raiz, 'dados')
  mkdirSync(path.join(origem, 'projetos', 'p1'), { recursive: true })
  writeFileSync(path.join(origem, 'projetos', 'p1', 'a.png'), Buffer.alloc(100, 1))
  reinicios = 0
  inst = criar_servidor({
    caminho_banco: path.join(origem, 'gangoy.sqlite'),
    porta: 0,
    dir_dados,
    reiniciar: () => {
      reinicios += 1
    },
    seguranca: { token: TOKEN },
  })
  definir_config(inst.banco, 'workspace_caminho', origem)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  servidor = inst.servidor as Server
  banco_api = inst.banco
})

afterEach(async () => {
  await inst.parar()
  rmSync(raiz, { recursive: true, force: true })
})

function chamar(rota: string, caminho: unknown, token: string | null = TOKEN): Promise<Response> {
  return fetch(`${base}/api/workspace/${rota}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Gangoy-Token': token } : {}) },
    body: JSON.stringify({ caminho }),
  })
}

describe('migrar-workspace 3.3 — rotas de troca', () => {
  it('mover sem perda: copia, grava o ponteiro com apagar_origem e reinicia', async () => {
    const destino = path.join(raiz, 'destino')
    const res = await chamar('mover', destino)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ reiniciando: true, caminho: destino })
    expect(ler_ponteiro(dir_dados)).toEqual({ caminho: destino, apagar_origem: origem })
    expect(existsSync(path.join(destino, 'gangoy.sqlite'))).toBe(true)
    expect(existsSync(path.join(destino, 'projetos', 'p1', 'a.png'))).toBe(true)
    await new Promise((r) => setTimeout(r, 20))
    expect(reinicios).toBe(1)
  })

  it('jobs ativos: 409 e nada copiado', async () => {
    banco_api
      .prepare(
        "INSERT INTO jobs (id, nome, prioridade, status, criado_em) VALUES ('j1', 'render', 'batch', 'executando', 1)",
      )
      .run()
    const destino = path.join(raiz, 'destino')
    const res = await chamar('mover', destino)
    expect(res.status).toBe(409)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.sugestao).toContain('cancele os jobs')
    expect(existsSync(destino)).toBe(false)
    expect(ler_ponteiro(dir_dados)).toBeNull()
    expect(reinicios).toBe(0)
  })

  it('destino ocupado: 409 e ponteiro intacto', async () => {
    const destino = path.join(raiz, 'ocupado')
    mkdirSync(destino)
    writeFileSync(path.join(destino, 'x.txt'), 'x')
    const res = await chamar('mover', destino)
    expect(res.status).toBe(409)
    expect(readdirSync(destino)).toEqual(['x.txt'])
    expect(ler_ponteiro(dir_dados)).toBeNull()
    expect(reinicios).toBe(0)
  })

  it('caminho inválido: 400', async () => {
    expect((await chamar('mover', 'relativo/pasta')).status).toBe(400)
    expect((await chamar('abrir', 42)).status).toBe(400)
  })

  it('abrir workspace válido: 200, ponteiro e reinício', async () => {
    const outro = path.join(raiz, 'outro')
    mkdirSync(outro)
    abrir_banco(path.join(outro, 'gangoy.sqlite')).close()
    const res = await chamar('abrir', outro)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ reiniciando: true, caminho: outro })
    expect(ler_ponteiro(dir_dados)).toEqual({ caminho: outro })
    await new Promise((r) => setTimeout(r, 20))
    expect(reinicios).toBe(1)
  })

  it('abrir pasta sem banco: 422', async () => {
    const vazia = path.join(raiz, 'vazia')
    mkdirSync(vazia)
    const res = await chamar('abrir', vazia)
    expect(res.status).toBe(422)
    expect(ler_ponteiro(dir_dados)).toBeNull()
    expect(reinicios).toBe(0)
  })

  it('sem token: 401', async () => {
    expect((await chamar('mover', path.join(raiz, 'd'), null)).status).toBe(401)
    expect((await chamar('abrir', origem, null)).status).toBe(401)
  })
})
