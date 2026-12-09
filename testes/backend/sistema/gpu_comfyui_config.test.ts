// movimento-real-comfyui · 3.4 (D9, D13) · GPU do ComfyUI escolhida na tela Sistema:
// GET /api/recursos traz `gpu_comfyui` e `gpu_comfyui_fixa`; PUT /api/recursos/gpu-comfyui grava
// na tabela config. Precedência: GANGOY_GPU_COMFYUI > config.gpu_comfyui > "0".
import { afterEach, describe, expect, it } from 'vitest'
import express from 'express'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import { definir_config, obter_config } from '../../../backend/nucleo/banco'
import { carregar_config } from '../../../backend/nucleo/config'
import { registrar_rotas_recursos } from '../../../backend/sistema/rotas_recursos'
import { tratar_erro } from '../../../backend/nucleo/erros'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'

const fonte: FonteRecursos = {
  listar_gpus: () => [
    { nome: 'GPU A', vram_total_gb: 12, vram_livre_gb: 9 },
    { nome: 'GPU B', vram_total_gb: 6, vram_livre_gb: 5 },
  ],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 8 }),
  informar_ram: () => ({ total_gb: 32, livre_gb: 20 }),
  informar_driver: () => null,
}

let servidor: Server | null = null
afterEach(() => {
  servidor?.close()
  servidor = null
})

async function subir(env: Record<string, string> = {}): Promise<{ base: string; banco: DatabaseSync }> {
  const banco = new DatabaseSync(':memory:')
  banco.exec('CREATE TABLE config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL)')
  const app = express()
  app.use(express.json())
  registrar_rotas_recursos(app, fonte, { banco, config: carregar_config(env, '/raiz') })
  app.use(tratar_erro)
  await new Promise<void>((resolve) => { servidor = app.listen(0, '127.0.0.1', () => resolve()) })
  return { base: `http://127.0.0.1:${(servidor!.address() as AddressInfo).port}`, banco }
}

const put = (base: string, gpu: unknown) =>
  fetch(`${base}/api/recursos/gpu-comfyui`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gpu }),
  })

describe('GPU do ComfyUI na tela Sistema', () => {
  it('padrão "0" e não fixa', async () => {
    const { base } = await subir()
    const corpo = (await (await fetch(`${base}/api/recursos`)).json()) as Record<string, unknown>
    expect(corpo.gpu_comfyui).toBe('0')
    expect(corpo.gpu_comfyui_fixa).toBe(false)
    expect(corpo.recursos).toBeDefined()
  })

  it('PUT com GPU "1" grava e o GET devolve "1"', async () => {
    const { base, banco } = await subir()
    const res = await put(base, '1')
    expect(res.status).toBe(200)
    expect(obter_config(banco, 'gpu_comfyui')).toBe('1')
    const corpo = (await (await fetch(`${base}/api/recursos`)).json()) as Record<string, unknown>
    expect(corpo.gpu_comfyui).toBe('1')
    expect(corpo.gpu_comfyui_fixa).toBe(false)
  })

  it('GPU inexistente → 400 em pt-BR e nada é gravado', async () => {
    const { base, banco } = await subir()
    const res = await put(base, '5')
    expect(res.status).toBe(400)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toMatch(/GPU/)
    expect(corpo.sugestao).toBeTruthy()
    expect(obter_config(banco, 'gpu_comfyui')).toBeNull()
    expect((await put(base, 'abc')).status).toBe(400)
  })

  it('com a variável definida o GET devolve a env e fixa; o PUT é recusado', async () => {
    const { base, banco } = await subir({ GANGOY_GPU_COMFYUI: '1' })
    definir_config(banco, 'gpu_comfyui', '0')
    const corpo = (await (await fetch(`${base}/api/recursos`)).json()) as Record<string, unknown>
    expect(corpo.gpu_comfyui).toBe('1')
    expect(corpo.gpu_comfyui_fixa).toBe(true)
    const res = await put(base, '0')
    expect(res.status).toBe(409)
    expect(obter_config(banco, 'gpu_comfyui')).toBe('0')
  })

  it('índice salvo que não existe mais na máquina cai para "0"', async () => {
    const { base, banco } = await subir()
    definir_config(banco, 'gpu_comfyui', '7')
    const corpo = (await (await fetch(`${base}/api/recursos`)).json()) as Record<string, unknown>
    expect(corpo.gpu_comfyui).toBe('0')
  })
})
