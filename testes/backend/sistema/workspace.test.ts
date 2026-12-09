// F0 · T-7 · Workspace manager (lado [T] do C-2):
//  - workspace_cria_estrutura: dado um diretório, cria projetos/, logs/ e gangoy.sqlite
//  - idempotente: rodar de novo não falha nem quebra a estrutura
//  - primeiro uso: antes, GET /api/workspace devolve pronto:false; depois do PUT, pronto:true
//    e a escolha persiste num novo acesso ao banco (reinício → o app não repete o diálogo)
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Server } from 'node:http'
import { criar_servidor } from '../../../backend/nucleo/servidor'
import { abrir_banco, obter_config } from '../../../backend/nucleo/banco'
import { criar_estrutura } from '../../../backend/sistema/workspace'

let dir_app: string
let banco_app: string
let servidor: Server | null = null
let base: string

beforeAll(async () => {
  // Banco do app em diretório temporário: o teste não pode poluir o workspace real.
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-ws-app-'))
  banco_app = path.join(dir_app, 'gangoy.sqlite')
  const inst = criar_servidor(banco_app, 0)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  servidor = inst.servidor
})

afterAll(() => {
  if (servidor) servidor.close(() => undefined)
  try {
    rmSync(dir_app, { recursive: true, force: true })
  } catch {
    /* diretório temporário; pode já ter sido removido */
  }
})

describe('F0 T-7 — workspace manager (C-2)', () => {
  it('workspace_cria_estrutura: dado um diretório, cria projetos/, logs/ e gangoy.sqlite', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-ws-nova-'))
    try {
      criar_estrutura(dir)
      expect(existsSync(path.join(dir, 'projetos'))).toBe(true)
      expect(existsSync(path.join(dir, 'logs'))).toBe(true)
      expect(existsSync(path.join(dir, 'gangoy.sqlite'))).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('idempotente: rodar de novo não falha nem quebra a estrutura', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-ws-nova-'))
    try {
      criar_estrutura(dir)
      expect(() => criar_estrutura(dir)).not.toThrow()
      expect(existsSync(path.join(dir, 'projetos'))).toBe(true)
      expect(existsSync(path.join(dir, 'logs'))).toBe(true)
      expect(existsSync(path.join(dir, 'gangoy.sqlite'))).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('primeiro_uso: confirma via API, estrutura criada, persiste e não repete no reinício', async () => {
    // Antes do primeiro uso: o app deve pedir (diálogo) e já tem pré-seleção em dev.
    let res = await fetch(`${base}/api/workspace`)
    expect(res.status).toBe(200)
    type Corpo = { pronto: boolean; caminho: string | null; sugestao?: string }
    let corpo: Corpo
    corpo = (await res.json()) as Corpo
    expect(corpo.pronto).toBe(false)
    expect(corpo.sugestao).toBeTruthy()

    // Usuário confirma a localização escolhida (o diálogo dispara este PUT).
    const destino = mkdtempSync(path.join(tmpdir(), 'gangoy-ws-destino-'))
    res = await fetch(`${base}/api/workspace`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caminho: destino }),
    })
    expect(res.status).toBe(200)
    corpo = (await res.json()) as { pronto: boolean; caminho: string | null }
    expect(corpo.pronto).toBe(true)
    expect(corpo.caminho).toBe(destino)
    expect(existsSync(path.join(destino, 'projetos'))).toBe(true)
    expect(existsSync(path.join(destino, 'logs'))).toBe(true)
    expect(existsSync(path.join(destino, 'gangoy.sqlite'))).toBe(true)

    // Simula "reabrir o app": novo acesso ao MESMO arquivo de banco.
    // Com primeiro_uso salvo, o estado segue pronto → não repete o diálogo.
    const banco_novo = abrir_banco(banco_app)
    try {
      expect(obter_config(banco_novo, 'primeiro_uso')).toBe('true')
      expect(obter_config(banco_novo, 'workspace_caminho')).toBe(destino)
    } finally {
      banco_novo.close()
    }

    // Entrada inválida (caminho relativo) → 400 com mensagem em pt-BR.
    const res400 = await fetch(`${base}/api/workspace`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caminho: 'pasta/relativa' }),
    })
    expect(res400.status).toBe(400)
    const erro400 = (await res400.json()) as { erro: string }
    expect(erro400.erro).toBeTruthy()

    rmSync(destino, { recursive: true, force: true })
  })
})
