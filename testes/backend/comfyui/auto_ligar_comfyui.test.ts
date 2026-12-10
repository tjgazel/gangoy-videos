// auto-abrir-comfyui · auto_ligar_comfyui com probes injetáveis (fakes literais, sem mock de fetch).
// kits-e-motores · 3.2/3.8 (D6): uma instância por placa da lista efetiva, porta = 8188 + índice da placa,
// em série; resultado por placa; PID registrado por porta (processo_comfyui).
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  auto_ligar_comfyui,
  type ProbesAutoLigarComfyUI,
} from '../../../backend/comfyui/servico_comfyui'
import {
  encerrar_comfyui,
  estado_instancias,
  limpar_registro_comfyui,
  pid_da_porta,
} from '../../../backend/comfyui/processo_comfyui'
import { PORTA_BASE_COMFYUI } from '../../../backend/nucleo/config'

const P0 = PORTA_BASE_COMFYUI
const P1 = PORTA_BASE_COMFYUI + 1

afterEach(() => limpar_registro_comfyui())

interface Lancamento {
  args: string[]
  opts: Record<string, unknown>
}

// Fábrica de fakes: `ativas` = portas que respondem ao health check; `sobe` = portas que
// passam a responder depois de lançadas; cada lançamento devolve um PID (1000 + índice).
// `eventos` registra a ordem de lançamentos e de checagens de saúde (para a série).
function fakes(opcoes: {
  placas?: string[]
  ativas?: number[]
  sobe?: number[]
  repo?: boolean
  deps?: boolean
  classe?: '720p' | '1080p' | '4k' | 'indisponivel'
}): { probes: ProbesAutoLigarComfyUI; lancamentos: Lancamento[]; eventos: string[] } {
  const ativas = new Set(opcoes.ativas ?? [])
  const sobe = new Set(opcoes.sobe ?? [])
  const lancamentos: Lancamento[] = []
  const eventos: string[] = []
  const probes: ProbesAutoLigarComfyUI = {
    placas: async () => opcoes.placas ?? ['0'],
    saude: async (porta) => {
      eventos.push(`saude:${porta}`)
      return ativas.has(porta)
    },
    repo_presente: async () => opcoes.repo ?? true,
    deps_ok: async () => opcoes.deps ?? true,
    classe_movimento: async () => opcoes.classe ?? '1080p',
    iniciar_processo: (args, opts) => {
      lancamentos.push({ args, opts })
      const porta = Number(args[args.indexOf('--port') + 1])
      eventos.push(`lanca:${porta}`)
      if (sobe.has(porta)) ativas.add(porta)
      return 1000 + lancamentos.length - 1
    },
    aguardar_ms: async () => {},
  }
  return { probes, lancamentos, eventos }
}

describe('kits-e-motores · 3.2 — auto-início por placa (D6)', () => {
  it('ComfyUI já ativo: lista ["0"] e 8188 responde → nada lançado', async () => {
    const { probes, lancamentos } = fakes({ ativas: [P0] })
    const r = await auto_ligar_comfyui(probes)
    expect(r.instancias).toEqual([{ placa: '0', porta: P0, resultado: 'ja_ativo' }])
    expect(lancamentos).toHaveLength(0)
    expect(pid_da_porta(P0)).toBeNull()
    expect(estado_instancias()).toEqual([{ porta: P0, estado: 'ativo' }])
  })

  it('ComfyUI inativo com repo instalado: lança main.py --cache-none e, quando responde, fica pronto', async () => {
    const { probes, lancamentos } = fakes({ sobe: [P0] })
    const r = await auto_ligar_comfyui(probes)
    expect(r.instancias).toEqual([{ placa: '0', porta: P0, resultado: 'lancado' }])
    expect(lancamentos).toHaveLength(1)
    expect(lancamentos[0].args[0]).toBe('main.py')
    expect(lancamentos[0].args).toContain('--cache-none')
    expect(pid_da_porta(P0)).toBe(1000)
    expect(estado_instancias()).toEqual([{ porta: P0, estado: 'ativo' }])
  })

  it('Repo ausente: nada lançado, resultado sem_repo', async () => {
    const { probes, lancamentos } = fakes({ repo: false })
    const r = await auto_ligar_comfyui(probes)
    expect(r.instancias).toEqual([{ placa: '0', porta: P0, resultado: 'sem_repo' }])
    expect(lancamentos).toHaveLength(0)
  })

  it('deps ausentes: mesma regra do repo (sem_repo), nada lançado', async () => {
    const { probes, lancamentos } = fakes({ deps: false })
    const r = await auto_ligar_comfyui(probes)
    expect(r.instancias[0].resultado).toBe('sem_repo')
    expect(lancamentos).toHaveLength(0)
  })

  it('sem GPU utilizável: falhou com erro sem_gpu, nada lançado', async () => {
    const { probes, lancamentos } = fakes({ classe: 'indisponivel' })
    const r = await auto_ligar_comfyui(probes)
    expect(r.instancias).toEqual([{ placa: '0', porta: P0, resultado: 'falhou', erro: 'sem_gpu' }])
    expect(lancamentos).toHaveLength(0)
  })

  it('Timeout de subida: a 1ª placa falha sem nova tentativa e a 2ª sobe', async () => {
    const { probes, lancamentos } = fakes({ placas: ['0', '1'], sobe: [P1] })
    const r = await auto_ligar_comfyui(probes, { tempo_limite_ms: 1500 })
    expect(r.instancias).toEqual([
      { placa: '0', porta: P0, resultado: 'falhou', erro: 'timeout' },
      { placa: '1', porta: P1, resultado: 'lancado' },
    ])
    expect(lancamentos.filter((l) => l.args.includes(String(P0)))).toHaveLength(1)
    expect(lancamentos).toHaveLength(2)
    expect(estado_instancias()).toEqual([
      { porta: P0, estado: 'erro', erro: 'timeout' },
      { porta: P1, estado: 'ativo' },
    ])
  })

  it('GPU configurada: lista ["1"] → --cuda-device 1 --port 8189 e CUDA_DEVICE_ORDER=PCI_BUS_ID', async () => {
    const { probes, lancamentos } = fakes({ placas: ['1'], sobe: [P1] })
    const r = await auto_ligar_comfyui(probes)
    expect(lancamentos[0].args).toEqual(['main.py', '--cache-none', '--cuda-device', '1', '--port', String(P1)])
    expect(r.instancias).toEqual([{ placa: '1', porta: P1, resultado: 'lancado' }])
    expect(lancamentos[0].opts).toEqual({ env: { CUDA_DEVICE_ORDER: 'PCI_BUS_ID' } })
  })

  it('sem probe placas: usa ["0"]', async () => {
    const { probes, lancamentos } = fakes({ sobe: [P0] })
    delete (probes as Partial<ProbesAutoLigarComfyUI>).placas
    await auto_ligar_comfyui(probes)
    expect(lancamentos[0].args).toEqual(['main.py', '--cache-none', '--cuda-device', '0', '--port', String(P0)])
  })

  it('Duas placas: nenhuma responde → dois lançamentos, em série', async () => {
    const { probes, lancamentos, eventos } = fakes({ placas: ['0', '1'], sobe: [P0, P1] })
    const r = await auto_ligar_comfyui(probes)
    expect(r.instancias.map((i) => i.resultado)).toEqual(['lancado', 'lancado'])
    expect(lancamentos.map((l) => l.args.slice(2))).toEqual([
      ['--cuda-device', '0', '--port', String(P0)],
      ['--cuda-device', '1', '--port', String(P1)],
    ])
    for (const l of lancamentos) expect(l.opts).toEqual({ env: { CUDA_DEVICE_ORDER: 'PCI_BUS_ID' } })
    // Série: a 1ª placa respondeu ao health check antes do lançamento da 2ª.
    const i_lanca1 = eventos.indexOf(`lanca:${P1}`)
    const i_pronta0 = eventos.lastIndexOf(`saude:${P0}`)
    expect(i_pronta0).toBeGreaterThan(eventos.indexOf(`lanca:${P0}`))
    expect(i_pronta0).toBeLessThan(i_lanca1)
  })

  it('Duas placas com timeout na 1ª: a 2ª só é lançada depois de estourar o timeout', async () => {
    const { probes, eventos } = fakes({ placas: ['0', '1'] })
    await auto_ligar_comfyui(probes, { tempo_limite_ms: 1500 })
    const checagens_p0 = eventos.filter((e) => e === `saude:${P0}`).length
    expect(checagens_p0).toBe(1 + 3) // 1 antes do lançamento + 3 esperas de 500 ms
    expect(eventos.lastIndexOf(`saude:${P0}`)).toBeLessThan(eventos.indexOf(`lanca:${P1}`))
  })
})

describe('kits-e-motores · 3.2 — encerramento das instâncias lançadas', () => {
  it('ComfyUI lançado pela API: duas instâncias → o encerrador recebe cada PID uma vez', async () => {
    const { probes } = fakes({ placas: ['0', '1'], sobe: [P0, P1] })
    await auto_ligar_comfyui(probes)
    const encerrador = vi.fn(async () => {})
    await encerrar_comfyui(encerrador)
    await encerrar_comfyui(encerrador)
    expect(encerrador.mock.calls).toEqual([[1000], [1001]])
  })

  it('ComfyUI já ativo: 8188 ativa no boot e 8189 lançada → só o PID da 8189', async () => {
    const { probes } = fakes({ placas: ['0', '1'], ativas: [P0], sobe: [P1] })
    await auto_ligar_comfyui(probes)
    const encerrador = vi.fn(async () => {})
    await encerrar_comfyui(encerrador)
    expect(encerrador.mock.calls).toEqual([[1000]])
  })
})
