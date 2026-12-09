// auto-abrir-comfyui · T-1.1 · auto_ligar_comfyui (design D-2, D-5):
// função pura com probes injetáveis — fakes literais, sem mock de fetch.
// Tarefa 1.1 cobre apenas: já ativo → no-op; sem repo/deps → motivo 'repo'.
// O lançamento do processo (iniciar_processo) só será chamado a partir da 2.1.
import { describe, expect, it } from 'vitest'
import {
  auto_ligar_comfyui,
  type ProbesAutoLigarComfyUI,
  type ResultadoAutoLigarComfyUI,
} from '../../../backend/comfyui/servico_comfyui'

// Fábrica de probes fake: conta chamadas de iniciar_processo e aguardar_ms
// para as asserções de "não chamado". aguardar_ms resolve imediato (ms zero).
function probes_fake(opcoes: {
  saude?: boolean
  repo_presente?: boolean
  deps_ok?: boolean
  classe_movimento?: '720p' | '1080p' | '4k' | 'indisponivel'
} = {}): ProbesAutoLigarComfyUI & {
  contagem_iniciar: () => number
  contagem_aguardar: () => number
} {
  let chamadas_iniciar = 0
  let chamadas_aguardar = 0
  const probes: ProbesAutoLigarComfyUI = {
    saude: async () => opcoes.saude ?? false,
    repo_presente: async () => opcoes.repo_presente ?? false,
    deps_ok: async () => opcoes.deps_ok ?? false,
    // D-7: máquina sem GPU utilizável → 'indisponivel' (default: '1080p').
    classe_movimento: async () => opcoes.classe_movimento ?? '1080p',
    iniciar_processo: () => {
      chamadas_iniciar += 1
    },
    aguardar_ms: async () => {
      chamadas_aguardar += 1
    },
  }
  return {
    ...probes,
    contagem_iniciar: () => chamadas_iniciar,
    contagem_aguardar: () => chamadas_aguardar,
  }
}

describe('auto-abrir-comfyui · T-1.1 — auto_ligar_comfyui (D-2, D-5)', () => {
  it('saude() → true: ComfyUI já ativo devolve { ligado: true } sem iniciar_processo (no-op, D-2)', async () => {
    const p = probes_fake({ saude: true })
    const r: ResultadoAutoLigarComfyUI = await auto_ligar_comfyui(p)
    expect(r).toEqual({ ligado: true })
    expect(p.contagem_iniciar()).toBe(0)
  })

  it('saude() → false e repo_presente() → false: motivo "repo", sem iniciar_processo', async () => {
    const p = probes_fake({ saude: false, repo_presente: false })
    const r = await auto_ligar_comfyui(p)
    expect(r).toEqual({ ligado: false, motivo: 'repo' })
    expect(p.contagem_iniciar()).toBe(0)
  })

  it('bônus: repo ok e deps_ok() → false: mesma regra motivo "repo", sem iniciar_processo', async () => {
    const p = probes_fake({ saude: false, repo_presente: true, deps_ok: false })
    const r = await auto_ligar_comfyui(p)
    expect(r).toEqual({ ligado: false, motivo: 'repo' })
    expect(p.contagem_iniciar()).toBe(0)
  })
})

// T-2.1 · design D-4/D-5/D-6: lançamento com spawn + loop de saude/aguardar.
describe('auto-abrir-comfyui · T-2.1 — lançamento + loop de espera (D-4, D-5, D-6)', () => {
  it('lança main.py --cache-none uma vez e devolve { ligado: true } quando saude() vira true', async () => {
    let saude_ativo = false
    const args_recebidos: string[] = []
    const probes: ProbesAutoLigarComfyUI = {
      saude: async () => saude_ativo,
      repo_presente: async () => true,
      deps_ok: async () => true,
      classe_movimento: async () => '1080p',
      // O fake do spawn ativa a instância: na 2ª verificação saude() passa a responder true.
      iniciar_processo: (args) => {
        args_recebidos.push(...args)
        saude_ativo = true
      },
      aguardar_ms: async () => {},
    }
    const r = await auto_ligar_comfyui(probes)
    expect(r).toEqual({ ligado: true })
    expect(args_recebidos).toHaveLength(4)
    expect(args_recebidos[0]).toBe('main.py')
    expect(args_recebidos).toContain('--cache-none') // D-6: VRAM liberada após cada render
  })

  it('iniciar_processo chamado 1x; timeout → { ligado: false, motivo: "timeout" } com tempo_limite_ms pequeno', async () => {
    let chamadas_iniciar = 0
    const probes: ProbesAutoLigarComfyUI = {
      saude: async () => false, // nunca ativa → timeout
      repo_presente: async () => true,
      deps_ok: async () => true,
      classe_movimento: async () => '1080p',
      iniciar_processo: () => {
        chamadas_iniciar += 1
      },
      aguardar_ms: async () => {},
    }
    const r = await auto_ligar_comfyui(probes, { tempo_limite_ms: 1500 })
    expect(r).toEqual({ ligado: false, motivo: 'timeout' })
    expect(chamadas_iniciar).toBe(1)
  })

  // T-2.2 · design D-7: sem GPU utilizável (indisponivel) → motivo 'sem_gpu',
  // sem spawn (um ComfyUI em CPU competiria com o Ollama por CPU/RAM).
  it('classe_movimento() → "indisponivel": motivo "sem_gpu", sem iniciar_processo (D-7)', async () => {
    const p = probes_fake({
      saude: false,
      repo_presente: true,
      deps_ok: true,
      classe_movimento: 'indisponivel',
    })
    const r = await auto_ligar_comfyui(p)
    expect(r).toEqual({ ligado: false, motivo: 'sem_gpu' })
    expect(p.contagem_iniciar()).toBe(0)
  })
})

// movimento-real-comfyui · T-3.2 · D9/D13: --cuda-device com a GPU efetiva (lida a
// cada início) e CUDA_DEVICE_ORDER=PCI_BUS_ID no ambiente do processo.
describe('movimento-real-comfyui · T-3.2 — auto-início com --cuda-device (D9, D13)', () => {
  it('GPU "1": args incluem --cuda-device 1 e opts.env.CUDA_DEVICE_ORDER = PCI_BUS_ID', async () => {
    let saude_ativo = false
    let args_recebidos: string[] = []
    let opts_recebidas: Record<string, unknown> = {}
    const probes: ProbesAutoLigarComfyUI = {
      saude: async () => saude_ativo,
      repo_presente: async () => true,
      deps_ok: async () => true,
      classe_movimento: async () => '1080p',
      gpu: async () => '1',
      iniciar_processo: (args, opts) => {
        args_recebidos = args
        opts_recebidas = opts
        saude_ativo = true
      },
      aguardar_ms: async () => {},
    }
    const r = await auto_ligar_comfyui(probes)
    expect(r).toEqual({ ligado: true })
    expect(args_recebidos).toEqual(['main.py', '--cache-none', '--cuda-device', '1'])
    expect(opts_recebidas).toEqual({ env: { CUDA_DEVICE_ORDER: 'PCI_BUS_ID' } })
  })

  it('sem probe gpu: usa "0" como GPU padrão', async () => {
    let saude_ativo = false
    let args_recebidos: string[] = []
    const probes: ProbesAutoLigarComfyUI = {
      saude: async () => saude_ativo,
      repo_presente: async () => true,
      deps_ok: async () => true,
      classe_movimento: async () => '1080p',
      iniciar_processo: (args) => {
        args_recebidos = args
        saude_ativo = true
      },
      aguardar_ms: async () => {},
    }
    await auto_ligar_comfyui(probes)
    expect(args_recebidos).toEqual(['main.py', '--cache-none', '--cuda-device', '0'])
  })
})
