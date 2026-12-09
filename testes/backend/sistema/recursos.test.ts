// F0 · T-14 · Recursos do dashboard (C-13, lado de dados): com perfil fake de
// 2 GPUs, a API devolve 2 linhas (nome, total, livre) + recomendações por
// classe conforme a matriz da T-8 (VRAM livre). A tela Dashboard é a verificação [V].
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Server } from 'node:http'
import { criar_servidor, fonte_recursos_dev } from '../../../backend/nucleo/servidor'
import { dados_recursos } from '../../../backend/sistema/rotas_recursos'
import { fonte_sistema, type FonteRecursos, type Gpu } from '../../../backend/sistema/perfil_recursos'

// Perfil fake de 2 GPUs (especificação: C-13 usa inventário fake injetável):
// uma com VRAM livre na faixa >= 8 GB e outra na faixa 4–<8 GB — classes distintas.
const DUAS_GPUS: Gpu[] = [
  { nome: 'NVIDIA GeForce RTX 3060', vram_total_gb: 12, vram_livre_gb: 9 },
  { nome: 'NVIDIA GeForce GTX 1660', vram_total_gb: 6, vram_livre_gb: 5 },
]

const fonte_fakes: FonteRecursos = {
  listar_gpus: () => DUAS_GPUS,
  informar_cpu: () => ({ nome: 'CPU de teste', nucleos: 8 }),
  informar_ram: () => ({ total_gb: 32, livre_gb: 20 }),
  informar_driver: () => null, // ativar-cuda-gpu · T-0.1 (D-4): fake sem driver
}

describe('F0 T-14 · recursos e classes (C-13)', () => {
  it('recursos_dois_gpus: nome, total e livre por placa + CPU/RAM', () => {
    const dados = dados_recursos(fonte_fakes)
    expect(dados.gpus).toHaveLength(2)
    expect(dados.gpus[0]).toMatchObject({
      nome: 'NVIDIA GeForce RTX 3060',
      vram_total_gb: 12,
      vram_livre_gb: 9,
    })
    expect(dados.gpus[1]).toMatchObject({
      nome: 'NVIDIA GeForce GTX 1660',
      vram_total_gb: 6,
      vram_livre_gb: 5,
    })
    expect(dados.cpu).toEqual({ nome: 'CPU de teste', nucleos: 8 })
    expect(dados.ram).toEqual({ total_gb: 32, livre_gb: 20 })
  })

  it('classes_conforme_matriz: livre 9 GB → grande/alta/4k; livre 5 GB → medio/media/1080p', () => {
    const dados = dados_recursos(fonte_fakes)
    expect(dados.gpus[0].classes).toEqual({ llm: 'grande', imagem: 'alta', movimento: '4k' })
    expect(dados.gpus[1].classes).toEqual({ llm: 'medio', imagem: 'media', movimento: '1080p' })
  })

  it('flag dev GANGOY_FAKE_GPS=1 → 2 GPUs fake; sem flag → delega à detecção real (nvidia-smi)', () => {
    const anterior = process.env.GANGOY_FAKE_GPS
    delete process.env.GANGOY_FAKE_GPS
    try {
      // T-4.1: sem a flag o boot cai na detecção real — a fonte dev deve
      // devolver exatamente o que fonte_sistema.listar_gpus() detecta (em
      // máquina com GPU: as placas reais; em CI sem nvidia-smi: []).
      expect(fonte_recursos_dev().listar_gpus()).toEqual(fonte_sistema.listar_gpus())
      process.env.GANGOY_FAKE_GPS = '1'
      expect(fonte_recursos_dev().listar_gpus()).toEqual([
        { nome: 'NVIDIA GPU (fake A)', vram_total_gb: 12, vram_livre_gb: 9 },
        { nome: 'NVIDIA GPU (fake B)', vram_total_gb: 8, vram_livre_gb: 5 },
      ])
    } finally {
      if (anterior !== undefined) process.env.GANGOY_FAKE_GPS = anterior
    }
  })

  it('sem_gpu: lista vazia (a tela mostra orientação clara)', () => {
    const sem = dados_recursos({
      listar_gpus: () => [],
      informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
      informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
      informar_driver: () => null, // ativar-cuda-gpu · T-0.1 (D-4)
    })
    expect(sem.gpus).toEqual([])
  })
})

describe('F0 T-14 · GET /api/recursos (C-13, lado de dados)', () => {
  let dir_temp: string
  let servidor: Server | null = null
  let base: string

  beforeAll(async () => {
    dir_temp = mkdtempSync(path.join(tmpdir(), 'gangoy-rec-'))
    // Fonte fake injetada no servidor: o teste não depende de GPU real (C-13).
    const inst = criar_servidor(path.join(dir_temp, 't.sqlite'), 0, fonte_fakes)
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

  it('devolve 2 GPUs com nome/total/livre + classes por placa', async () => {
    const res = await fetch(`${base}/api/recursos`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as {
      recursos: {
        gpus: Array<{
          nome: string
          vram_total_gb: number
          vram_livre_gb: number
          classes: { llm: string; imagem: string; movimento: string }
        }>
        cpu: { nome: string; nucleos: number }
        ram: { total_gb: number; livre_gb: number }
      }
    }
    expect(corpo.recursos.gpus).toHaveLength(2)
    expect(corpo.recursos.gpus[0]).toMatchObject({
      nome: 'NVIDIA GeForce RTX 3060',
      vram_total_gb: 12,
      vram_livre_gb: 9,
      classes: { llm: 'grande', imagem: 'alta', movimento: '4k' },
    })
    expect(corpo.recursos.gpus[1].classes).toEqual({
      llm: 'medio',
      imagem: 'media',
      movimento: '1080p',
    })
    expect(corpo.recursos.cpu).toEqual({ nome: 'CPU de teste', nucleos: 8 })
    expect(corpo.recursos.ram).toEqual({ total_gb: 32, livre_gb: 20 })
  })
})
