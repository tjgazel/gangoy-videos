// movimento-real-comfyui · 3.1 (D9) · GPU do ComfyUI no Config e roteamento de render_imagem/render_movimento.
import { describe, expect, it } from 'vitest'
import { carregar_config } from '../../../backend/nucleo/config'
import { escolher_gpu } from '../../../backend/fila/agendador_gpu'

const DUAS_GPUS = [{ vram_livre_gb: 9 }, { vram_livre_gb: 5 }]

describe('escolher_gpu com a GPU do ComfyUI', () => {
  it('render_imagem e render_movimento vão para a GPU do ComfyUI', () => {
    expect(escolher_gpu('render_imagem', DUAS_GPUS, '1')).toBe('1')
    expect(escolher_gpu('render_movimento', DUAS_GPUS, '1')).toBe('1')
  })

  it('render_video não usa GPU (compartilhada)', () => {
    expect(escolher_gpu('render_video', DUAS_GPUS, '1')).toBeNull()
  })

  it('padrão "0" e índice inexistente cai para "0"', () => {
    expect(escolher_gpu('render_imagem', DUAS_GPUS)).toBe('0')
    expect(escolher_gpu('render_movimento', DUAS_GPUS, '5')).toBe('0')
    expect(escolher_gpu('render_movimento', DUAS_GPUS, 'abc')).toBe('0')
  })

  it('sem GPUs, nada é roteado', () => {
    expect(escolher_gpu('render_movimento', [], '1')).toBeNull()
  })
})

describe('Config.gpu_comfyui', () => {
  it('padrão "0" e lê GANGOY_GPU_COMFYUI', () => {
    expect(carregar_config({}, '/raiz').gpu_comfyui).toBe('0')
    expect(carregar_config({ GANGOY_GPU_COMFYUI: '1' }, '/raiz').gpu_comfyui).toBe('1')
  })
})
