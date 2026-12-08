// vozes-gratis 2.6 · Sondas do VoxCPM2 e do transcritor e o painel de
// ferramentas (spec voz-local-voxcpm, "VoxCPM2 como ferramenta instalável":
// "Sonda sem GPU adequada"). Tudo falso: sem Python, sem nvidia-smi, sem rede.
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  instalar_ferramenta,
  NOMES_FERRAMENTAS,
  verificar_ferramenta,
  type ProbesFerramentas,
} from '../backend/modulos/ferramentas'
import {
  caminhos_voz_local,
  sondar_transcritor,
  sondar_voxcpm,
  voz_local_pronta,
  type DepsVozLocal,
} from '../backend/modulos/instalar_voz_local'
import type { Gpu } from '../backend/modulos/perfil_recursos'

const RAIZ = path.join('C:', 'app', 'ferramentas')
const C = caminhos_voz_local(RAIZ, path.join(RAIZ, 'python', 'python.exe'))

const GPU_16: Gpu = { nome: 'NVIDIA GeForce RTX 5060 Ti', vram_total_gb: 16, vram_livre_gb: 14 }
const GPU_6: Gpu = { nome: 'NVIDIA GeForce RTX 2060', vram_total_gb: 6, vram_livre_gb: 5 }

interface Maquina {
  pacotes?: boolean
  modelo?: boolean
  whisper?: boolean
  gpus?: Gpu[]
  torch_cuda?: boolean
}

function deps_maquina(m: Maquina = {}): DepsVozLocal & { comandos: string[][] } {
  const estado = { pacotes: true, modelo: true, whisper: true, gpus: [GPU_16], torch_cuda: true, ...m }
  const comandos: string[][] = []
  return {
    comandos,
    executar: async (_exe, args) => {
      comandos.push([...args])
      if (args.includes('pip')) estado.pacotes = true
      else if (args.join(' ').includes('openbmb/VoxCPM2')) estado.modelo = true
      else if (args.join(' ').includes('faster-whisper-small')) estado.whisper = true
    },
    // Código de saída do `python -c`: 0 ok; 2 torch sem CUDA; 1 import falhou.
    checar_python: async (codigo) => {
      if (!codigo.includes(JSON.stringify(C.site))) return 1
      if (!estado.pacotes) return 1
      if (codigo.includes('voxcpm') && codigo.includes('torch')) return estado.torch_cuda ? 0 : 2
      return 0
    },
    existe: (caminho) =>
      (caminho === C.marcador_modelo && estado.modelo) || (caminho === C.marcador_whisper && estado.whisper),
    listar_gpus: () => estado.gpus,
  }
}

describe('vozes-gratis 2.6 — sonda do VoxCPM2', () => {
  it('pronto: pacotes no site, modelo baixado e NVIDIA com 8 GB ou mais', async () => {
    const r = await sondar_voxcpm(deps_maquina(), C)
    expect(r.estado).toBe('pronto')
  })

  it('não instalado: faltam os pacotes', async () => {
    const r = await sondar_voxcpm(deps_maquina({ pacotes: false }), C)
    expect(r.estado).toBe('nao_instalado')
    expect(r.motivo).toMatch(/instal/i)
  })

  it('não instalado: falta o modelo', async () => {
    const r = await sondar_voxcpm(deps_maquina({ modelo: false }), C)
    expect(r.estado).toBe('nao_instalado')
    expect(r.motivo).toContain('modelo')
  })

  it('indisponível sem GPU NVIDIA, com motivo em pt-BR', async () => {
    const r = await sondar_voxcpm(deps_maquina({ gpus: [] }), C)
    expect(r.estado).toBe('indisponivel')
    expect(r.motivo).toContain('GPU NVIDIA')
  })

  it('indisponível com VRAM abaixo de 8 GB', async () => {
    const r = await sondar_voxcpm(deps_maquina({ gpus: [GPU_6] }), C)
    expect(r.estado).toBe('indisponivel')
    expect(r.motivo).toContain('8 GB')
    expect(r.motivo).toContain('6')
  })

  it('basta uma GPU com 8 GB entre várias', async () => {
    const r = await sondar_voxcpm(deps_maquina({ gpus: [GPU_6, GPU_16] }), C)
    expect(r.estado).toBe('pronto')
  })

  it('indisponível quando o torch não enxerga CUDA', async () => {
    const r = await sondar_voxcpm(deps_maquina({ torch_cuda: false }), C)
    expect(r.estado).toBe('indisponivel')
    expect(r.motivo).toContain('CUDA')
  })

  it('voz_local_pronta() é true só no estado pronto', async () => {
    expect(await voz_local_pronta(deps_maquina(), C)).toBe(true)
    expect(await voz_local_pronta(deps_maquina({ gpus: [] }), C)).toBe(false)
    expect(await voz_local_pronta(deps_maquina({ modelo: false }), C)).toBe(false)
  })
})

describe('vozes-gratis 2.6 — sonda própria do transcritor', () => {
  it('pronto sem GPU: faster_whisper importável do site e modelo baixado', async () => {
    const deps = deps_maquina({ gpus: [] })
    let codigo_visto = ''
    const checar = deps.checar_python
    deps.checar_python = async (codigo) => { codigo_visto = codigo; return checar(codigo) }
    const r = await sondar_transcritor(deps, C)
    expect(r.estado).toBe('pronto')
    expect(codigo_visto).toContain('faster_whisper')
    expect(codigo_visto).not.toContain('voxcpm')
  })

  it('não instalado sem o modelo do whisper ou sem os pacotes', async () => {
    expect((await sondar_transcritor(deps_maquina({ whisper: false }), C)).estado).toBe('nao_instalado')
    expect((await sondar_transcritor(deps_maquina({ pacotes: false }), C)).estado).toBe('nao_instalado')
  })
})

function probes_com(deps: DepsVozLocal | undefined): ProbesFerramentas {
  return {
    ffmpeg_binario: () => null,
    ollama_version: async () => null,
    python_binario: () => null,
    comfyui_saude: async () => false,
    comfyui_repo_presente: async () => false,
    comfyui_deps_ok: async () => false,
    kokoro_presente: async () => false,
    comfyui_torch_cuda: async () => false,
    voz_local: deps,
    caminhos_voz_local: C,
  }
}

describe('vozes-gratis 2.6 — VoxCPM2 e transcritor no painel', () => {
  it('as duas ferramentas aparecem na lista', () => {
    expect(NOMES_FERRAMENTAS).toContain('voxcpm')
    expect(NOMES_FERRAMENTAS).toContain('transcritor')
  })

  it('verificar: pronto → ok; não instalado → ausente; indisponível → falha com o motivo', async () => {
    expect((await verificar_ferramenta(probes_com(deps_maquina()), 'voxcpm'))?.estado).toBe('ok')
    expect((await verificar_ferramenta(probes_com(deps_maquina({ modelo: false })), 'voxcpm'))?.estado).toBe('ausente')
    const sem_gpu = await verificar_ferramenta(probes_com(deps_maquina({ gpus: [] })), 'voxcpm')
    expect(sem_gpu?.estado).toBe('falha')
    expect(sem_gpu?.mensagem).toContain('Indisponível')
    expect(sem_gpu?.mensagem).toContain('GPU NVIDIA')
    expect((await verificar_ferramenta(probes_com(deps_maquina({ gpus: [] })), 'transcritor'))?.estado).toBe('ok')
  })

  it('instalar VoxCPM2: instala e passa a ok; a segunda vez é no-op', async () => {
    const deps = deps_maquina({ pacotes: false, modelo: false, whisper: false })
    const primeira = await instalar_ferramenta(probes_com(deps), 'voxcpm')
    expect(primeira?.estado).toBe('ok')
    expect(deps.comandos.length).toBe(3)
    const segunda = await instalar_ferramenta(probes_com(deps), 'voxcpm')
    expect(segunda?.estado).toBe('ok')
    expect(deps.comandos.length).toBe(3)
  })

  it('instalar VoxCPM2 sem GPU adequada não baixa nada', async () => {
    const deps = deps_maquina({ pacotes: false, modelo: false, gpus: [GPU_6] })
    const r = await instalar_ferramenta(probes_com(deps), 'voxcpm')
    expect(r?.estado).toBe('falha')
    expect(deps.comandos).toHaveLength(0)
  })

  it('instalar o transcritor não baixa o modelo VoxCPM2', async () => {
    const deps = deps_maquina({ pacotes: false, modelo: false, whisper: false, gpus: [] })
    const r = await instalar_ferramenta(probes_com(deps), 'transcritor')
    expect(r?.estado).toBe('ok')
    expect(deps.comandos.map((a) => a.join(' ')).join('\n')).not.toContain('openbmb/VoxCPM2')
  })

  it('sem sonda injetada (probes antigas): ausente, sem rodar nada', async () => {
    const r = await verificar_ferramenta(probes_com(undefined), 'voxcpm')
    expect(r?.estado).toBe('ausente')
  })
})
