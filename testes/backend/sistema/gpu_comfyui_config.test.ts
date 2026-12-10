// kits-e-motores · 3.1 (D6) · Placas do ComfyUI: `gpus_comfyui` (JSON na tabela config) com a lista
// de placas; padrão = toda GPU com 12 GB ou mais (ou ["0"]); GANGOY_GPU_COMFYUI fixa uma lista de um
// item. Porta = 8188 + índice da placa (3.8), qualquer que seja a posição na lista. GET /api/recursos traz `gpus_comfyui` e `gpus_comfyui_fixa`;
// PUT /api/recursos/gpus-comfyui ({ gpus: string[] }) valida e grava.
import { afterEach, describe, expect, it, vi } from 'vitest'
import express from 'express'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import { definir_config, obter_config } from '../../../backend/nucleo/banco'
import { carregar_config } from '../../../backend/nucleo/config'
import { registrar_rotas_recursos } from '../../../backend/sistema/rotas_recursos'
import { gpus_comfyui_efetivas, porta_da_placa, url_da_placa } from '../../../backend/fila/agendador_gpu'
import { tratar_erro } from '../../../backend/nucleo/erros'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import type { ProbesAutoLigarComfyUI } from '../../../backend/comfyui/servico_comfyui'
import {
  estado_instancias,
  limpar_registro_comfyui,
  pid_da_porta,
  registrar_pid_comfyui,
} from '../../../backend/comfyui/processo_comfyui'

const gpu = (vram_total_gb: number) => ({ nome: `GPU ${vram_total_gb}`, vram_total_gb, vram_livre_gb: vram_total_gb - 1 })
const duas_16 = [gpu(16), gpu(16)]
const fonte_de = (gpus: ReturnType<typeof gpu>[]): FonteRecursos => ({
  listar_gpus: () => gpus,
  informar_cpu: () => ({ nome: 'CPU', nucleos: 8 }),
  informar_ram: () => ({ total_gb: 32, livre_gb: 20 }),
  informar_driver: () => null,
})
const sem_env = carregar_config({}, '/raiz')
const com_env = carregar_config({ GANGOY_GPU_COMFYUI: '1' }, '/raiz')

describe('gpus_comfyui_efetivas', () => {
  it('Padrão com duas placas: duas GPUs de 16 GB e nada salvo → ["0","1"], portas 8188 e 8189', () => {
    const lista = gpus_comfyui_efetivas(sem_env, null, duas_16)
    expect(lista).toEqual(['0', '1'])
    expect(porta_da_placa('0', lista)).toBe(8188)
    expect(porta_da_placa('1', lista)).toBe(8189)
    expect(url_da_placa('0', lista)).toBe('http://127.0.0.1:8188')
    expect(url_da_placa('1', lista)).toBe('http://127.0.0.1:8189')
  })

  it('o padrão só pega GPUs com 12 GB ou mais', () => {
    expect(gpus_comfyui_efetivas(sem_env, null, [gpu(8), gpu(16)])).toEqual(['1'])
    expect(gpus_comfyui_efetivas(sem_env, null, [gpu(12), gpu(8)])).toEqual(['0'])
    expect(gpus_comfyui_efetivas(sem_env, null, [gpu(8)])).toEqual(['0'])
  })

  it('sem GPU no perfil → ["0"]', () => {
    expect(gpus_comfyui_efetivas(sem_env, null, [])).toEqual(['0'])
  })

  it('a variável fixa a lista de um item e ignora o salvo', () => {
    expect(gpus_comfyui_efetivas(com_env, '["0"]', duas_16)).toEqual(['1'])
  })

  it('lista salva válida prevalece sobre o padrão', () => {
    expect(gpus_comfyui_efetivas(sem_env, '["1"]', duas_16)).toEqual(['1'])
    expect(gpus_comfyui_efetivas(sem_env, '["1","0"]', duas_16)).toEqual(['1', '0'])
  })

  it('salvo inválido cai no padrão', () => {
    for (const salva of ['{quebrado', '["7"]', '[]', '["0","0"]', '"1"', '[1]']) {
      expect(gpus_comfyui_efetivas(sem_env, salva, duas_16)).toEqual(['0', '1'])
    }
  })

  it('kits-e-motores 3.8 — porta pelo índice da placa: lista ["1"] → 8189', () => {
    expect(porta_da_placa('1', ['1'])).toBe(8189)
    expect(url_da_placa('1', ['1'])).toBe('http://127.0.0.1:8189')
    expect(porta_da_placa('0', ['1'])).toBeNull()
    expect(porta_da_placa('1', ['1', '0'])).toBe(8189)
    expect(porta_da_placa('0', ['1', '0'])).toBe(8188)
  })

  it('placa fora da lista → null', () => {
    expect(porta_da_placa('2', ['0', '1'])).toBeNull()
    expect(url_da_placa('2', ['0', '1'])).toBeNull()
  })
})

let servidor: Server | null = null
afterEach(() => {
  servidor?.close()
  servidor = null
  limpar_registro_comfyui()
})

async function subir(
  env: Record<string, string> = {},
  gpus = duas_16,
  comfyui?: NonNullable<Parameters<typeof registrar_rotas_recursos>[2]>['comfyui'],
): Promise<{ base: string; banco: DatabaseSync }> {
  const banco = new DatabaseSync(':memory:')
  banco.exec('CREATE TABLE config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL)')
  const app = express()
  app.use(express.json())
  registrar_rotas_recursos(app, fonte_de(gpus), { banco, config: carregar_config(env, '/raiz'), comfyui })
  app.use(tratar_erro)
  await new Promise<void>((resolve) => { servidor = app.listen(0, '127.0.0.1', () => resolve()) })
  return { base: `http://127.0.0.1:${(servidor!.address() as AddressInfo).port}`, banco }
}

const put = (base: string, gpus: unknown) =>
  fetch(`${base}/api/recursos/gpus-comfyui`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gpus }),
  })
const get = async (base: string) => (await (await fetch(`${base}/api/recursos`)).json()) as Record<string, unknown>

describe('Placas do ComfyUI na API', () => {
  it('GET traz a lista padrão e não fixa', async () => {
    const { base } = await subir()
    const corpo = await get(base)
    expect(corpo.gpus_comfyui).toEqual(['0', '1'])
    expect(corpo.gpus_comfyui_fixa).toBe(false)
    expect(corpo.recursos).toBeDefined()
  })

  it('PUT válido grava o JSON e o GET devolve a lista', async () => {
    const { base, banco } = await subir()
    const res = await put(base, ['1'])
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ gpus_comfyui: ['1'], gpus_comfyui_fixa: false })
    expect(JSON.parse(obter_config(banco, 'gpus_comfyui')!)).toEqual(['1'])
    expect((await get(base)).gpus_comfyui).toEqual(['1'])
  })

  it('Lista inválida → 400 em pt-BR e a config não muda', async () => {
    const { base, banco } = await subir()
    definir_config(banco, 'gpus_comfyui', '["1"]')
    for (const gpus of [['0', '0'], ['7'], [], 'abc', undefined, [1]]) {
      const res = await put(base, gpus)
      expect(res.status).toBe(400)
      const corpo = (await res.json()) as { erro: string; sugestao: string }
      expect(corpo.erro).toMatch(/placa|GPU/i)
      expect(corpo.sugestao).toBeTruthy()
    }
    expect(obter_config(banco, 'gpus_comfyui')).toBe('["1"]')
  })

  it('com a variável o GET devolve a env fixa e o PUT é recusado com 409', async () => {
    const { base, banco } = await subir({ GANGOY_GPU_COMFYUI: '1' })
    definir_config(banco, 'gpus_comfyui', '["0"]')
    const corpo = await get(base)
    expect(corpo.gpus_comfyui).toEqual(['1'])
    expect(corpo.gpus_comfyui_fixa).toBe(true)
    const res = await put(base, ['0'])
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toMatch(/GANGOY_GPU_COMFYUI/)
    expect(obter_config(banco, 'gpus_comfyui')).toBe('["0"]')
  })
})

// kits-e-motores · 3.8 (D6) · O PUT sobe ou encerra só a instância da placa que entrou ou saiu da
// lista. Encerrar vale só para a instância lançada pelo app (PID registrado); a de fora fica.
describe('Desligar uma placa (lado da API)', () => {
  // Lançador e encerrador falsos: nada de ComfyUI de verdade.
  function falsos(ativas: Set<number>) {
    const lancamentos: string[][] = []
    const encerrados: number[] = []
    const probes: ProbesAutoLigarComfyUI = {
      saude: async (porta) => ativas.has(porta),
      repo_presente: async () => true,
      deps_ok: async () => true,
      classe_movimento: async () => '1080p',
      iniciar_processo: (args) => {
        lancamentos.push(args)
        ativas.add(Number(args[args.indexOf('--port') + 1]))
        return 4000 + lancamentos.length
      },
      aguardar_ms: async () => {},
    }
    const encerrador = async (pid: number): Promise<void> => {
      encerrados.push(pid)
    }
    return { probes, lancamentos, encerrados, comfyui: { probes: () => probes, encerrador } }
  }
  const estado = (porta: number) => estado_instancias().find((e) => e.porta === porta)?.estado

  it('tirar a 1 encerra só a 8189 lançada; pôr de volta sobe só a placa 1', async () => {
    const ativas = new Set([8188, 8189])
    const { lancamentos, encerrados, comfyui } = falsos(ativas)
    const { base, banco } = await subir({}, duas_16, comfyui)
    definir_config(banco, 'gpus_comfyui', '["0","1"]')
    registrar_pid_comfyui(8188, 111)
    registrar_pid_comfyui(8189, 222)

    expect((await put(base, ['0'])).status).toBe(200)
    expect(encerrados).toEqual([222])
    expect(pid_da_porta(8188)).toBe(111)
    expect(pid_da_porta(8189)).toBeNull()
    expect(estado(8189)).toBe('parado')
    expect(lancamentos).toEqual([])

    ativas.delete(8189)
    expect((await put(base, ['0', '1'])).status).toBe(200)
    await vi.waitFor(() => expect(estado(8189)).toBe('ativo'))
    expect(lancamentos).toEqual([['main.py', '--cache-none', '--cuda-device', '1', '--port', '8189']])
    expect(pid_da_porta(8189)).toBe(4001)
    expect(encerrados).toEqual([222])
  })

  it('a 8189 de fora (sem PID) não é encerrada ao tirar a placa 1', async () => {
    const { lancamentos, encerrados, comfyui } = falsos(new Set([8188, 8189]))
    const { base, banco } = await subir({}, duas_16, comfyui)
    definir_config(banco, 'gpus_comfyui', '["0","1"]')
    registrar_pid_comfyui(8188, 111)
    expect((await put(base, ['0'])).status).toBe(200)
    expect(encerrados).toEqual([])
    expect(pid_da_porta(8188)).toBe(111)
    expect(lancamentos).toEqual([])
  })

})
