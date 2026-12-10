// endurecer-app · 5.6 · Encerramento do ComfyUI lançado pela API (auto-abrir-comfyui).
// kits-e-motores · 3.2 (D6) · Registro por porta (mapa porta → PID) e estado das instâncias.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  definir_estado_instancia,
  encerrar_comfyui,
  encerrar_porta_comfyui,
  estado_instancias,
  limpar_registro_comfyui,
  pid_da_porta,
  pids_registrados,
  registrar_pid_comfyui,
} from '../../../backend/comfyui/processo_comfyui'
import { PORTA_BASE_COMFYUI } from '../../../backend/nucleo/config'

const P0 = PORTA_BASE_COMFYUI
const P1 = PORTA_BASE_COMFYUI + 1

afterEach(() => limpar_registro_comfyui())

describe('encerrar_comfyui', () => {
  it('ComfyUI lançado pela API: o encerrador recebe o PID uma vez', async () => {
    const encerrador = vi.fn(async () => {})
    registrar_pid_comfyui(P0, 4321)
    await encerrar_comfyui(encerrador)
    await encerrar_comfyui(encerrador) // segunda parada não repete
    expect(encerrador).toHaveBeenCalledTimes(1)
    expect(encerrador).toHaveBeenCalledWith(4321)
  })

  it('duas portas registradas: cada PID uma vez e o estado vira parado', async () => {
    const encerrador = vi.fn(async () => {})
    registrar_pid_comfyui(P0, 10)
    registrar_pid_comfyui(P1, 11)
    definir_estado_instancia(P0, 'ativo')
    definir_estado_instancia(P1, 'ativo')
    await encerrar_comfyui(encerrador)
    expect(encerrador.mock.calls).toEqual([[10], [11]])
    expect(pids_registrados()).toEqual([])
    expect(estado_instancias()).toEqual([
      { porta: P0, estado: 'parado' },
      { porta: P1, estado: 'parado' },
    ])
  })

  it('ComfyUI já ativo (nada lançado): o encerrador não é chamado', async () => {
    const encerrador = vi.fn(async () => {})
    await encerrar_comfyui(encerrador)
    expect(encerrador).not.toHaveBeenCalled()
  })

  it('falha do encerrador não impede a parada', async () => {
    registrar_pid_comfyui(P0, 7)
    await expect(encerrar_comfyui(async () => { throw new Error('x') })).resolves.toBeUndefined()
  })
})

describe('registro por porta', () => {
  it('pids_registrados e pid_da_porta', () => {
    registrar_pid_comfyui(P1, 22)
    registrar_pid_comfyui(P0, 21)
    expect(pids_registrados()).toEqual([
      { porta: P0, pid: 21 },
      { porta: P1, pid: 22 },
    ])
    expect(pid_da_porta(P0)).toBe(21)
    expect(pid_da_porta(P1 + 5)).toBeNull()
  })

  it('encerrar_porta_comfyui encerra e esquece só aquela porta', async () => {
    const encerrador = vi.fn(async () => {})
    registrar_pid_comfyui(P0, 31)
    registrar_pid_comfyui(P1, 32)
    definir_estado_instancia(P1, 'ativo')
    await encerrar_porta_comfyui(P1, encerrador)
    expect(encerrador.mock.calls).toEqual([[32]])
    expect(pids_registrados()).toEqual([{ porta: P0, pid: 31 }])
    expect(estado_instancias()).toEqual([{ porta: P1, estado: 'parado' }])
  })

  it('encerrar_porta_comfyui sem PID registrado não chama o encerrador', async () => {
    const encerrador = vi.fn(async () => {})
    await encerrar_porta_comfyui(P0, encerrador)
    expect(encerrador).not.toHaveBeenCalled()
  })
})
