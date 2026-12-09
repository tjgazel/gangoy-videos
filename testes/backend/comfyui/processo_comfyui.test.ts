// endurecer-app · 5.6 · Encerramento do ComfyUI lançado pela API (auto-abrir-comfyui).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { encerrar_comfyui, limpar_registro_comfyui, registrar_pid_comfyui } from '../../../backend/comfyui/processo_comfyui'

afterEach(() => limpar_registro_comfyui())

describe('encerrar_comfyui', () => {
  it('ComfyUI lançado pela API: o encerrador recebe o PID uma vez', async () => {
    const encerrador = vi.fn(async () => {})
    registrar_pid_comfyui(4321)
    await encerrar_comfyui(encerrador)
    await encerrar_comfyui(encerrador) // segunda parada não repete
    expect(encerrador).toHaveBeenCalledTimes(1)
    expect(encerrador).toHaveBeenCalledWith(4321)
  })

  it('ComfyUI já ativo (nada lançado): o encerrador não é chamado', async () => {
    const encerrador = vi.fn(async () => {})
    await encerrar_comfyui(encerrador)
    expect(encerrador).not.toHaveBeenCalled()
  })

  it('falha do encerrador não impede a parada', async () => {
    registrar_pid_comfyui(7)
    await expect(encerrar_comfyui(async () => { throw new Error('x') })).resolves.toBeUndefined()
  })
})
