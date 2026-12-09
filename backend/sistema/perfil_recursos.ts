// F0 · T-8 · Perfil de recursos (C-3): nome, VRAM total e VRAM livre por GPU,
// mais CPU/RAM. A fonte é injetável (o teste usa inventário fake); a fonte
// padrão lê node:os e, para GPUs/driver, o nvidia-smi.
// ativar-cuda-gpu · T-0.1 (D-4): tipos/parsing do nvidia-smi e do driver.
// ativar-cuda-gpu · T-0.2 (D-4): spawn real do nvidia-smi (CSV --query-gpu para
// a lista de GPUs; banner do nvidia-smi puro para versão do driver + CUDA UMD),
// com timeout curto, cache por processo e runner injetável para teste.
import os from 'node:os'
import { execFileSync } from 'node:child_process'

export interface Gpu {
  nome: string
  vram_total_gb: number
  vram_livre_gb: number
}

// ativar-cuda-gpu · T-0.1 (D-4): versão do driver NVIDIA e UMD do CUDA.
export interface GpuDriver {
  versao: string
  cuda_umd: string | null
}

export interface Cpu {
  nome: string
  nucleos: number
}

export interface Ram {
  total_gb: number
  livre_gb: number
}

export interface PerfilRecursos {
  gpus: Gpu[]
  // ativar-cuda-gpu · T-0.1 (D-4): null = sem driver NVIDIA detectado.
  driver: GpuDriver | null
  cpu: Cpu
  ram: Ram
}

// Fonte de informações do sistema: injetável para testar com inventário fake.
export interface FonteRecursos {
  listar_gpus(): Gpu[]
  informar_cpu(): Cpu
  informar_ram(): Ram
  // ativar-cuda-gpu · T-0.1 (D-4): null quando não há driver NVIDIA.
  informar_driver(): GpuDriver | null
}

function gb(bytes: number): number {
  return Math.round((bytes / 2 ** 30) * 10) / 10
}

// ativar-cuda-gpu · T-0.1 (D-4): MiB → GB arredondado a 1 casa (mesmo padrão
// de arredondamento de gb(), mas a entrada já é MiB — divide por 1024).
function mib_para_gb(mib: number): number {
  return Math.round((mib / 1024) * 10) / 10
}

// ativar-cuda-gpu · T-0.1 (D-4): parsing da saída de
// `nvidia-smi --query-gpu=name,memory.total,memory.free,driver_version --format=csv,noheader,nounits`:
// uma linha por GPU. Linha com menos de 4 colunas ou número inválido é
// ignorada (não lança); csv vazio ou sem linhas válidas → [].
export function interpretar_nvidia_smi(csv: string): Gpu[] {
  const gpus: Gpu[] = []
  for (const linha of csv.split('\n')) {
    const [nome, total, livre] = linha.split(',').map((parte) => parte.trim())
    if (!nome || !total || !livre) continue
    const total_mib = Number(total)
    const livre_mib = Number(livre)
    if (!Number.isFinite(total_mib) || !Number.isFinite(livre_mib)) continue
    gpus.push({
      nome,
      vram_total_gb: mib_para_gb(total_mib),
      vram_livre_gb: mib_para_gb(livre_mib),
    })
  }
  return gpus
}

// ativar-cuda-gpu · T-0.1 (D-4): monta o registro do driver a partir dos
// valores já extraídos; cuda_umd pode ser null (ex.: driver sem UMD).
export function interpretar_driver_smi(versao: string, cuda_umd: string | null): GpuDriver {
  return { versao, cuda_umd }
}

// ativar-cuda-gpu · T-0.2 (D-4): parsing do BANNER do nvidia-smi puro. A linha
// do banner é "| NVIDIA-SMI 621.01   KMD Version: 621.01   CUDA UMD Version: 13.5 |":
// a versão do driver vem de "NVIDIA-SMI <versao>"; o CUDA UMD vem SÓ de
// "CUDA UMD Version: <x.y>" (o CSV do --query-gpu não o contém). Texto sem o
// banner → null; banner sem "CUDA UMD Version" → cuda_umd: null.
export function interpretar_banner_smi(texto: string): { versao: string; cuda_umd: string | null } | null {
  const versao = texto.match(/NVIDIA-SMI\s+(\S+)/)?.[1]
  if (!versao) return null
  const umd = texto.match(/CUDA UMD Version:\s*(\S+)/)?.[1] ?? null
  return { versao, cuda_umd: umd }
}

// ativar-cuda-gpu · T-0.2 (D-4): runner do nvidia-smi — devolve o stdout ou
// lança. Injetável para teste (o runner fake devolve stdout fake ou lança,
// simulando binário ausente do PATH); null restaura o runner real.
type Spawner = (args: string[]) => string

// ativar-cuda-gpu · T-0.2 (D-4): spawn real via execFileSync com timeout curto
// (5000ms): nvidia-smi é lento (centenas de ms) e o inventário é lido uma única
// vez por processo (cache abaixo), então o evento fica bloqueado só na 1ª leitura.
// execFile (assíncrono) não serve: a interface FonteRecursos é síncrona e as
// rotas/probes chamam listar_gpus/informar_driver sem await.
function spawner_real(args: string[]): string {
  return execFileSync('nvidia-smi', args, {
    timeout: 5000,
    encoding: 'utf-8',
  })
}

let spawner_atual: Spawner = spawner_real

export function injetar_spawner(fn: Spawner | null): void {
  spawner_atual = fn ?? spawner_real
  // O novo runner pode ter saída diferente da real → invalida o cache.
  reset_cache()
}

// ativar-cuda-gpu · T-0.2 (D-4): o inventário é lido uma única vez por processo;
// reset_cache() limpa o cache (uso: injeção de teste, e não há outro hoje).
let inventario_lido = false
let gpus_cache: Gpu[] = []
let driver_cache: GpuDriver | null = null
// movimento-real-comfyui · D10: a VRAM livre muda com o uso (Ollama, ComfyUI); a lista de GPUs
// expira em 2 s para o pré-check de movimento e o agendador verem o valor atual.
const VALIDADE_GPUS_MS = 2000
let gpus_lidas_em = 0
let relogio_gpus: () => number = Date.now

export function injetar_relogio_gpus(fn: (() => number) | null): void {
  relogio_gpus = fn ?? Date.now
}

export function reset_cache(): void {
  inventario_lido = false
  gpus_cache = []
  driver_cache = null
  gpus_lidas_em = 0
}

function ler_gpus(): void {
  try {
    gpus_cache = interpretar_nvidia_smi(
      spawner_atual(['--query-gpu=name,memory.total,memory.free,driver_version', '--format=csv,noheader,nounits']),
    )
  } catch {
    gpus_cache = []
  }
  gpus_lidas_em = relogio_gpus()
}

// ativar-cuda-gpu · T-0.2 (D-4): lê as duas fontes do nvidia-smi — o CSV do
// --query-gpu (lista de GPUs) e o banner do nvidia-smi puro (versão do driver +
// CUDA UMD). Sem binário no PATH ou spawn falhando (timeout incluído) → lista
// vazia + driver null; nunca lança (D-2).
function ler_inventario(): void {
  if (inventario_lido) return
  inventario_lido = true
  ler_gpus()
  try {
    const banner = interpretar_banner_smi(spawner_atual([]))
    driver_cache = banner ? interpretar_driver_smi(banner.versao, banner.cuda_umd) : null
  } catch {
    driver_cache = null
  }
}

// Fonte padrão (Windows): CPU e RAM via node:os; GPU e driver via nvidia-smi
// (ativar-cuda-gpu · T-0.2 (D-4)); o driver é lido uma vez e a lista de GPUs expira em 2 s.
export const fonte_sistema: FonteRecursos = {
  listar_gpus: () => {
    if (inventario_lido && relogio_gpus() - gpus_lidas_em >= VALIDADE_GPUS_MS) ler_gpus()
    ler_inventario()
    return gpus_cache
  },
  informar_cpu: () => ({
    nome: os.cpus()[0]?.model ?? 'CPU desconhecida',
    nucleos: os.cpus().length,
  }),
  informar_ram: () => ({
    total_gb: gb(os.totalmem()),
    livre_gb: gb(os.freemem()),
  }),
  informar_driver: () => {
    ler_inventario()
    return driver_cache
  },
}

// C-3: dado um inventário (real ou fake), retorna nome/VRAM por GPU + CPU/RAM;
// ativar-cuda-gpu · T-0.1 (D-4): inclui o driver (null quando não detectado).
export function perfil_recursos(fonte: FonteRecursos = fonte_sistema): PerfilRecursos {
  return {
    gpus: fonte.listar_gpus(),
    driver: fonte.informar_driver(),
    cpu: fonte.informar_cpu(),
    ram: fonte.informar_ram(),
  }
}
