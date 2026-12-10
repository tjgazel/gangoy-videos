// movimento-real-comfyui · 3.1 (D9) · GPU do ComfyUI no Config e roteamento de render_imagem/render_movimento.
import { describe, expect, it } from 'vitest'
import { carregar_config } from '../../../backend/nucleo/config'
import { escolher_gpu, normalizar_gpu_comfyui } from '../../../backend/fila/agendador_gpu'

const DUAS_GPUS = [{ vram_livre_gb: 9 }, { vram_livre_gb: 5 }]

// kits-e-motores · 3.5 (D7): a placa sai da lista do ComfyUI na hora de executar (grupo).
describe('escolher_gpu com o grupo do ComfyUI', () => {
  it('render_imagem e render_movimento vão para o grupo "comfyui"', () => {
    expect(escolher_gpu('render_imagem', DUAS_GPUS)).toBe('comfyui')
    expect(escolher_gpu('render_movimento', DUAS_GPUS)).toBe('comfyui')
  })

  it('render_video não usa GPU (compartilhada)', () => {
    expect(escolher_gpu('render_video', DUAS_GPUS)).toBeNull()
  })

  it('sem GPUs, nada é roteado', () => {
    expect(escolher_gpu('render_movimento', [])).toBeNull()
  })

  it('normalizar_gpu_comfyui: índice inexistente ou inválido cai para "0"', () => {
    expect(normalizar_gpu_comfyui('1', 2)).toBe('1')
    expect(normalizar_gpu_comfyui('5', 2)).toBe('0')
    expect(normalizar_gpu_comfyui('abc', 2)).toBe('0')
  })
})

describe('Config.gpu_comfyui', () => {
  it('padrão "0" e lê GANGOY_GPU_COMFYUI', () => {
    expect(carregar_config({}, '/raiz').gpu_comfyui).toBe('0')
    expect(carregar_config({ GANGOY_GPU_COMFYUI: '1' }, '/raiz').gpu_comfyui).toBe('1')
  })
})
