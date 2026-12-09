// migrar-workspace · 3.1 (D4) · Primeiro uso leva o banco ao workspace e grava o ponteiro.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Server } from 'node:http'
import { criar_servidor } from '../../../backend/nucleo/servidor'
import { abrir_banco, obter_config } from '../../../backend/nucleo/banco'
import { ler_ponteiro } from '../../../backend/sistema/ponteiro_workspace'

let raiz: string
let dir_dados: string
let inst: ReturnType<typeof criar_servidor>
let servidor: Server
let base: string
let chamadas_reiniciar: number

beforeEach(async () => {
  raiz = mkdtempSync(path.join(tmpdir(), 'gangoy-pu-'))
  dir_dados = path.join(raiz, 'dados')
  mkdirSync(dir_dados, { recursive: true })
  chamadas_reiniciar = 0
  inst = criar_servidor({
    caminho_banco: path.join(dir_dados, 'gangoy.sqlite'),
    porta: 0,
    dir_dados,
    reiniciar: () => {
      chamadas_reiniciar += 1
    },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  servidor = inst.servidor as Server
})

afterEach(async () => {
  await inst.parar()
  rmSync(raiz, { recursive: true, force: true })
})

function colocar(caminho: string): Promise<Response> {
  return fetch(`${base}/api/workspace`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caminho }),
  })
}

describe('migrar-workspace 3.1 — primeiro uso', () => {
  it('Primeiro uso grava o ponteiro', async () => {
    const destino = path.join(raiz, 'ws')
    const res = await colocar(destino)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { reiniciando: boolean; pronto: boolean }
    expect(corpo.reiniciando).toBe(true)
    expect(ler_ponteiro(dir_dados)).toEqual({ caminho: destino })
    expect(existsSync(path.join(destino, 'gangoy.sqlite'))).toBe(true)
    expect(existsSync(path.join(destino, 'projetos'))).toBe(true)
    expect(existsSync(path.join(destino, 'logs'))).toBe(true)
    const copia = abrir_banco(path.join(destino, 'gangoy.sqlite'))
    try {
      expect(obter_config(copia, 'workspace_caminho')).toBe(destino)
      expect(obter_config(copia, 'primeiro_uso')).toBe('true')
    } finally {
      copia.close()
    }
    await new Promise((r) => setTimeout(r, 20))
    expect(chamadas_reiniciar).toBe(1)
  })

  it('recusa com 409 quando o destino já tem banco', async () => {
    const destino = path.join(raiz, 'ws')
    mkdirSync(destino, { recursive: true })
    writeFileSync(path.join(destino, 'gangoy.sqlite'), 'qualquer')
    const res = await colocar(destino)
    expect(res.status).toBe(409)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toContain('gangoy.sqlite')
    expect(corpo.sugestao).toContain('Abrir workspace existente')
    expect(ler_ponteiro(dir_dados)).toBeNull()
    expect(chamadas_reiniciar).toBe(0)
  })
})
