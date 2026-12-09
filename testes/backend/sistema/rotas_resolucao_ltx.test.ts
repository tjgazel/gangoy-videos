// movimento-real-comfyui · Resolução do LTX na tela Sistema: GET e PUT /api/recursos/resolucao-ltx.
// Padrão 960x544 (normalização de workflow_movimento); só 832x480, 960x544 e 1216x704 são aceitas.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'

const TOKEN = 'token-de-teste'
const OPCOES = ['832x480', '960x544', '1216x704']

const fonte: FonteRecursos = {
  listar_gpus: () => [{ nome: 'GPU A', vram_total_gb: 12, vram_livre_gb: 9 }],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 8 }),
  informar_ram: () => ({ total_gb: 32, livre_gb: 20 }),
  informar_driver: () => null,
}

let dir: string
let inst: InstanciaServidor
let base: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-resolucao-ltx-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    fonte_recursos: fonte,
    seguranca: { token: TOKEN, origens: [] },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

const cabecalhos = { 'Content-Type': 'application/json', 'X-Gangoy-Token': TOKEN }

const ler = async (): Promise<Record<string, unknown>> =>
  (await (await fetch(`${base}/api/recursos/resolucao-ltx`, { headers: cabecalhos })).json()) as Record<string, unknown>

const put = (resolucao_ltx: unknown) =>
  fetch(`${base}/api/recursos/resolucao-ltx`, {
    method: 'PUT',
    headers: cabecalhos,
    body: JSON.stringify({ resolucao_ltx }),
  })

describe('Resolução do LTX na tela Sistema', () => {
  it('padrão 960x544 e as três opções', async () => {
    const corpo = await ler()
    expect(corpo.resolucao_ltx).toBe('960x544')
    expect(corpo.opcoes).toEqual(OPCOES)
  })

  it('PUT 1216x704 → 200 e o GET seguinte devolve 1216x704', async () => {
    const res = await put('1216x704')
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as Record<string, unknown>
    expect(corpo.resolucao_ltx).toBe('1216x704')
    expect(corpo.opcoes).toEqual(OPCOES)
    expect((await ler()).resolucao_ltx).toBe('1216x704')
  })

  it('PUT fora das opções → 400 em pt-BR e nada é gravado', async () => {
    const res = await put('1920x1080')
    expect(res.status).toBe(400)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toMatch(/resolução/)
    expect(corpo.sugestao).toMatch(/832x480/)
    expect((await ler()).resolucao_ltx).toBe('960x544')
  })
})
