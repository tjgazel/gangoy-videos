// vozes-gratis · 4.4 · GPU da voz configurável (spec voz-local-voxcpm: "GPU da voz configurável").
// Chave `gpu_voz` na tabela config: vazia ou "auto" = automática (GPU ≠ 0 de mais VRAM livre);
// "0", "1"… = sempre essa GPU. GET /api/recursos traz `gpu_voz`; PUT /api/recursos/gpu-voz grava.
// Um índice que não existe mais na máquina volta a ser automática.
import { afterEach, describe, expect, it } from 'vitest'
import express from 'express'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { abrir_banco, definir_config, obter_config } from '../../../backend/nucleo/banco'
import { carregar_config } from '../../../backend/nucleo/config'
import { registrar_rotas_recursos } from '../../../backend/sistema/rotas_recursos'
import { tratar_erro } from '../../../backend/nucleo/erros'
import { escolher_gpu, gpu_voz_efetiva } from '../../../backend/fila/agendador_gpu'
import { criar_executor } from '../../../backend/fila/executor_jobs'
import { relogio_real } from '../../../backend/nucleo/relogio'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'

// Duas GPUs: a "0" com mais VRAM livre; na automática a voz vai para a "1" mesmo assim.
const DUAS_GPUS = [
  { nome: 'GPU A', vram_total_gb: 24, vram_livre_gb: 20 },
  { nome: 'GPU B', vram_total_gb: 16, vram_livre_gb: 10 },
]

describe('gpu_voz_efetiva e escolher_gpu com a GPU da voz', () => {
  it('GPU escolhida "0" com duas GPUs → "0"', () => {
    expect(gpu_voz_efetiva(DUAS_GPUS, '0')).toBe('0')
    expect(escolher_gpu('sintetizar_voz', DUAS_GPUS, '0', '0')).toBe('0')
  })

  it('automática (null, vazia ou "auto") com duas GPUs → "1"', () => {
    for (const salva of [null, '', 'auto']) {
      expect(gpu_voz_efetiva(DUAS_GPUS, salva)).toBe('1')
      expect(escolher_gpu('sintetizar_voz', DUAS_GPUS, '0', salva)).toBe('1')
    }
    expect(escolher_gpu('sintetizar_voz', DUAS_GPUS)).toBe('1')
  })

  it('índice inexistente ou inválido volta para a automática', () => {
    expect(gpu_voz_efetiva(DUAS_GPUS, '5')).toBe('1')
    expect(gpu_voz_efetiva(DUAS_GPUS, 'abc')).toBe('1')
  })

  it('sem GPUs → null; a GPU da voz não muda imagem nem enredo', () => {
    expect(gpu_voz_efetiva([], '0')).toBeNull()
    expect(escolher_gpu('render_imagem', DUAS_GPUS, '0', '1')).toBe('0')
    expect(escolher_gpu('gerar_enredo', DUAS_GPUS, '0', '1')).toBeNull()
  })
})

describe('job de voz pelo executor', () => {
  let dir = ''
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true })
    dir = ''
  })

  async function gpu_do_job(gpu_voz: string | null | (() => string | null)): Promise<string | null> {
    dir = mkdtempSync(path.join(tmpdir(), 'gangoy-gpu-voz-'))
    const banco = abrir_banco(path.join(dir, 'teste.sqlite'))
    const ctl = criar_manipulador_controlado()
    const executor = criar_executor({
      banco,
      relogio: relogio_real,
      manipuladores: { sintetizar_voz: ctl.manipulador },
      gpus: DUAS_GPUS,
      gpu_voz,
    })
    const job = executor.enfileirar({ nome: 'sintetizar_voz' })
    await executor.parar()
    banco.close()
    return job.gpu
  }

  it('com a GPU da voz em "0" e duas GPUs, o job de voz roda na GPU 0', async () => {
    expect(await gpu_do_job('0')).toBe('0')
    expect(await gpu_do_job(() => '0')).toBe('0')
  })

  it('com "Automática" e duas GPUs, o job de voz roda na GPU 1', async () => {
    expect(await gpu_do_job('auto')).toBe('1')
    expect(await gpu_do_job(null)).toBe('1')
  })
})

const fonte: FonteRecursos = {
  listar_gpus: () => DUAS_GPUS,
  informar_cpu: () => ({ nome: 'CPU', nucleos: 8 }),
  informar_ram: () => ({ total_gb: 32, livre_gb: 20 }),
  informar_driver: () => null,
}

let servidor: Server | null = null
afterEach(() => {
  servidor?.close()
  servidor = null
})

async function subir(): Promise<{ base: string; banco: DatabaseSync }> {
  const banco = new DatabaseSync(':memory:')
  banco.exec('CREATE TABLE config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL)')
  const app = express()
  app.use(express.json())
  registrar_rotas_recursos(app, fonte, { banco, config: carregar_config({}, '/raiz') })
  app.use(tratar_erro)
  await new Promise<void>((resolve) => { servidor = app.listen(0, '127.0.0.1', () => resolve()) })
  return { base: `http://127.0.0.1:${(servidor!.address() as AddressInfo).port}`, banco }
}

const put = (base: string, gpu: unknown) =>
  fetch(`${base}/api/recursos/gpu-voz`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gpu }),
  })

const ler = async (base: string) => (await (await fetch(`${base}/api/recursos`)).json()) as Record<string, unknown>

describe('rotas da GPU da voz', () => {
  it('padrão "auto"', async () => {
    const { base } = await subir()
    expect((await ler(base)).gpu_voz).toBe('auto')
  })

  it('PUT "0" grava e o GET devolve "0"; PUT "auto" volta para a automática', async () => {
    const { base, banco } = await subir()
    const res = await put(base, '0')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ gpu_voz: '0' })
    expect(obter_config(banco, 'gpu_voz')).toBe('0')
    expect((await ler(base)).gpu_voz).toBe('0')

    const auto = await put(base, 'auto')
    expect(auto.status).toBe(200)
    expect(obter_config(banco, 'gpu_voz')).toBe('auto')
    expect((await ler(base)).gpu_voz).toBe('auto')
  })

  it('índice inválido → 400 em pt-BR e nada é gravado', async () => {
    const { base, banco } = await subir()
    for (const gpu of ['5', 'abc', -1, null]) {
      const res = await put(base, gpu)
      expect(res.status).toBe(400)
      const corpo = (await res.json()) as { erro: string }
      expect(corpo.erro).toBe('Essa GPU não existe nesta máquina.')
    }
    expect(obter_config(banco, 'gpu_voz')).toBeNull()
  })

  it('índice salvo que não existe mais na máquina volta a ser automática na leitura', async () => {
    const { base, banco } = await subir()
    definir_config(banco, 'gpu_voz', '3')
    expect((await ler(base)).gpu_voz).toBe('auto')
  })
})
