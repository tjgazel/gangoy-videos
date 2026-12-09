// F0 · T-8 · Perfil de recursos (C-3, lado [T]):
//  - perfil_detecta_por_gpu: dado um inventário fake com 2 GPUs, retorna nome,
//    VRAM total e VRAM livre por placa, mais CPU/RAM
//  - gpu_sem_inventario: sem GPUs, a lista fica vazia (não quebra)
//  - fonte_sistema: em execução real (Windows), CPU/RAM coerentes via node:os
import { afterAll, describe, expect, it } from 'vitest'
import {
  interpretar_banner_smi,
  interpretar_driver_smi,
  interpretar_nvidia_smi,
  injetar_spawner,
  injetar_relogio_gpus,
  fonte_sistema,
  perfil_recursos,
  reset_cache,
  type FonteRecursos,
  type Gpu,
} from '../../../backend/sistema/perfil_recursos'

const gpus_fake: Gpu[] = [
  { nome: 'Placa A', vram_total_gb: 8, vram_livre_gb: 6 },
  { nome: 'Placa B', vram_total_gb: 12, vram_livre_gb: 2 },
]

const fonte_fake: FonteRecursos = {
  listar_gpus: () => gpus_fake,
  informar_cpu: () => ({ nome: 'CPU fake', nucleos: 8 }),
  informar_ram: () => ({ total_gb: 32, livre_gb: 20 }),
  informar_driver: () => null, // ativar-cuda-gpu · T-0.1 (D-4): fake sem driver
}

describe('F0 T-8 — perfil de recursos (C-3)', () => {
  it('perfil_detecta_por_gpu: inventário com 2 GPUs → uma entrada por placa + CPU/RAM', () => {
    const perfil = perfil_recursos(fonte_fake)
    expect(perfil.gpus).toHaveLength(2)
    expect(perfil.gpus[0]).toEqual({ nome: 'Placa A', vram_total_gb: 8, vram_livre_gb: 6 })
    expect(perfil.gpus[1]).toEqual({ nome: 'Placa B', vram_total_gb: 12, vram_livre_gb: 2 })
    expect(perfil.cpu).toEqual({ nome: 'CPU fake', nucleos: 8 })
    expect(perfil.ram).toEqual({ total_gb: 32, livre_gb: 20 })
  })

  it('gpu_sem_inventario: sem GPU detectada, gpus fica vazio e o perfil continua válido', () => {
    const perfil = perfil_recursos({
      listar_gpus: () => [],
      informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
      informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
      informar_driver: () => null, // ativar-cuda-gpu · T-0.1 (D-4)
    })
    expect(perfil.gpus).toEqual([])
    expect(perfil.cpu.nucleos).toBe(4)
  })

  it('fonte_sistema_em_execucao: no Windows devolve CPU com núcleos e RAM coerentes', () => {
    const perfil = perfil_recursos(fonte_sistema)
    expect(perfil.cpu.nucleos).toBeGreaterThan(0)
    expect(perfil.ram.total_gb).toBeGreaterThan(0)
    expect(perfil.ram.livre_gb).toBeGreaterThanOrEqual(0)
    expect(perfil.ram.livre_gb).toBeLessThanOrEqual(perfil.ram.total_gb)
  })
})

// ativar-cuda-gpu · T-0.1 (D-4): parsing puro da saída de nvidia-smi.
// Formato de entrada (csv,noheader,nounits), uma linha por GPU:
//   NVIDIA GeForce RTX 5070 Ti, 16303, 4980, 621.01
describe('ativar-cuda-gpu T-0.1 — parsing de nvidia-smi (D-4)', () => {
  const csv_2_gpus = [
    'NVIDIA GeForce RTX 5070 Ti, 16303, 4980, 621.01',
    'NVIDIA GeForce RTX 5060 Ti, 16311, 5321, 621.01',
  ].join('\n')

  it('nvidia_smi_csv_2_gpus: devolve 2 GPUs com nome e VRAM em GB arredondada a 1 casa', () => {
    const gpus = interpretar_nvidia_smi(csv_2_gpus)
    expect(gpus).toHaveLength(2)
    // 16303 MiB → 15.92 GB → 15.9; 4980 MiB → 4.86 GB → 4.9
    expect(gpus[0]).toEqual({ nome: 'NVIDIA GeForce RTX 5070 Ti', vram_total_gb: 15.9, vram_livre_gb: 4.9 })
    // 16311 MiB → 15.93 GB → 15.9; 5321 MiB → 5.20 GB → 5.2
    expect(gpus[1]).toEqual({ nome: 'NVIDIA GeForce RTX 5060 Ti', vram_total_gb: 15.9, vram_livre_gb: 5.2 })
  })

  it('nvidia_smi_csv_vazio: csv sem linhas → lista vazia (não lança)', () => {
    expect(interpretar_nvidia_smi('')).toEqual([])
  })

  it('nvidia_smi_linha_malformada: linha com colunas/números inválidos é ignorada, a válida é mantida', () => {
    const csv = [
      'GPU com colunas insuficientes',
      'NVIDIA GeForce RTX 5070 Ti, 16303, 4980, 621.01',
    ].join('\n')
    expect(interpretar_nvidia_smi(csv)).toEqual([
      { nome: 'NVIDIA GeForce RTX 5070 Ti', vram_total_gb: 15.9, vram_livre_gb: 4.9 },
    ])
  })

  it('interpretar_driver_smi: monta o registro do driver (cuda_umd pode ser null)', () => {
    expect(interpretar_driver_smi('621.01', '13.5')).toEqual({ versao: '621.01', cuda_umd: '13.5' })
    expect(interpretar_driver_smi('621.01', null)).toEqual({ versao: '621.01', cuda_umd: null })
  })

  it('perfil_fake_sem_driver: fonte fake sem driver NVIDIA → perfil.driver null', () => {
    const perfil = perfil_recursos(fonte_fake)
    expect(perfil.driver).toBeNull()
  })
})

// ativar-cuda-gpu · T-0.2 (D-4): detecção real via nvidia-smi. O CSV do
// --query-gpu NÃO contém o CUDA UMD — ele vem só do banner do nvidia-smi puro
// (linha "| NVIDIA-SMI 621.01 ... CUDA UMD Version: 13.5 |"). O spawn é
// injetável: o runner fake devolve o stdout fake de cada variante do comando
// ou lança para simular nvidia-smi ausente do PATH.
const CSV_2_GPUS = [
  'NVIDIA GeForce RTX 5070 Ti, 16303, 4980, 621.01',
  'NVIDIA GeForce RTX 5060 Ti, 16311, 5321, 621.01',
].join('\n')

const BANNER_SMI = [
  'Mon Nov 10 21:04:33 2026       +-------------------------------------------+',
  '| NVIDIA-SMI 621.01   KMD Version: 621.01   CUDA UMD Version: 13.5   |',
].join('\n')

describe('ativar-cuda-gpu T-0.2 — detecção real (D-4)', () => {
  afterAll(() => {
    // Restaura o runner real (e limpa o cache) para o resto do processo.
    injetar_spawner(null)
  })

  it('smi_completo: CSV de 2 GPUs + banner com CUDA UMD → perfil com 2 GPUs e driver { versao, cuda_umd }', () => {
    const spawner_fake = (args: string[]): string =>
      args.includes('--query-gpu=name,memory.total,memory.free,driver_version')
        ? CSV_2_GPUS
        : BANNER_SMI
    injetar_spawner(spawner_fake)
    const perfil = perfil_recursos(fonte_sistema)
    expect(perfil.gpus).toHaveLength(2)
    expect(perfil.gpus[0]).toEqual({ nome: 'NVIDIA GeForce RTX 5070 Ti', vram_total_gb: 15.9, vram_livre_gb: 4.9 })
    expect(perfil.gpus[1]).toEqual({ nome: 'NVIDIA GeForce RTX 5060 Ti', vram_total_gb: 15.9, vram_livre_gb: 5.2 })
    expect(perfil.driver).toEqual({ versao: '621.01', cuda_umd: '13.5' })
  })

  it('sem_nvidia_smi: runner que lança (binário ausente do PATH) → lista vazia, driver null, perfil sem exceção', () => {
    injetar_spawner(() => {
      throw new Error("nvidia-smi: não encontrado (simula PATH sem o binário)")
    })
    const perfil = perfil_recursos(fonte_sistema)
    expect(perfil.gpus).toEqual([])
    expect(perfil.driver).toBeNull()
  })

  it('cache_do_inventario: spawn uma única vez por processo; reset_cache faz ler de novo', () => {
    let chamadas = 0
    injetar_spawner((args: string[]) => {
      chamadas++
      return args.some((a) => a.startsWith('--query-gpu=')) ? CSV_2_GPUS : BANNER_SMI
    })
    expect(perfil_recursos(fonte_sistema).gpus).toHaveLength(2)
    expect(perfil_recursos(fonte_sistema).gpus).toHaveLength(2)
    expect(perfil_recursos(fonte_sistema).driver).toEqual({ versao: '621.01', cuda_umd: '13.5' })
    expect(chamadas).toBe(2) // CSV + banner; segunda e terceira leituras usam o cache
    reset_cache()
    expect(perfil_recursos(fonte_sistema).gpus).toHaveLength(2)
    expect(chamadas).toBe(4) // cache limpo → novo spawn
  })

  // movimento-real-comfyui · D10: a VRAM livre muda durante o uso (Ollama, ComfyUI); a lista de
  // GPUs expira em 2 s para o pré-check de movimento ver o valor atual. O driver segue lido 1 vez.
  it('vram_livre_atualiza: a lista de GPUs expira após 2 s; o banner do driver não é relido', () => {
    let agora = 1_000_000
    let livre = 15000
    const chamadas = { csv: 0, banner: 0 }
    injetar_relogio_gpus(() => agora)
    injetar_spawner((args: string[]) => {
      if (args.some((a) => a.startsWith('--query-gpu='))) {
        chamadas.csv++
        return `NVIDIA GeForce RTX 5060 Ti, 16311, ${livre}, 621.01\n`
      }
      chamadas.banner++
      return BANNER_SMI
    })
    expect(fonte_sistema.listar_gpus()[0].vram_livre_gb).toBeGreaterThan(14)
    livre = 3400
    agora += 1500
    expect(fonte_sistema.listar_gpus()[0].vram_livre_gb).toBeGreaterThan(14) // ainda no cache
    agora += 600
    expect(fonte_sistema.listar_gpus()[0].vram_livre_gb).toBeLessThan(4) // expirou → relê
    expect(fonte_sistema.informar_driver()).toEqual({ versao: '621.01', cuda_umd: '13.5' })
    expect(chamadas).toEqual({ csv: 2, banner: 1 })
    injetar_relogio_gpus(null)
  })

  it('interpretar_banner_smi: extrai versão do driver e CUDA UMD do banner do nvidia-smi puro', () => {
    expect(interpretar_banner_smi(BANNER_SMI)).toEqual({ versao: '621.01', cuda_umd: '13.5' })
  })

  it('interpretar_banner_smi_sem_umd: banner sem "CUDA UMD Version" → cuda_umd null (versão mantida)', () => {
    const banner = '| NVIDIA-SMI 621.01   KMD Version: 621.01   Driver Version: 621.01 |'
    expect(interpretar_banner_smi(banner)).toEqual({ versao: '621.01', cuda_umd: null })
  })

  it('interpretar_banner_smi_sem_banner: texto sem o banner do nvidia-smi → null', () => {
    expect(interpretar_banner_smi('Error: No devices were found')).toBeNull()
  })
})
