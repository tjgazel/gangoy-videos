// movimento-real-comfyui · 3.4 · Seletor da GPU do ComfyUI: lista as GPUs, emite a gravação,
// desabilita quando fixo pela variável e avisa para reiniciar o ComfyUI.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import SeletorGpuComfyui from '../../frontend/src/componentes/seletor_gpu_comfyui.vue'

const gpus = [
  { nome: 'GPU A', vram_total_gb: 12 },
  { nome: 'GPU B', vram_total_gb: 6 },
]

describe('seletor_gpu_comfyui', () => {
  it('lista as GPUs, marca a atual e grava ao trocar, com o aviso de reinício', async () => {
    const gravar = vi.fn(async () => undefined)
    const carregar = vi.fn(async () => ({ gpus, gpu_comfyui: '0', gpu_comfyui_fixa: false }))
    const wrapper = montar(SeletorGpuComfyui, { props: { carregar, gravar } })
    await flushPromises()
    const opcoes = wrapper.findAll('input[type="radio"]')
    expect(opcoes).toHaveLength(2)
    expect(wrapper.text()).toContain('GPU A')
    expect(wrapper.text()).toContain('GPU B')
    expect((opcoes[0].element as { checked: boolean }).checked).toBe(true)

    await opcoes[1].setValue(true)
    await flushPromises()
    expect(gravar).toHaveBeenCalledWith('1')
    expect(wrapper.text()).toContain('Reinicie o ComfyUI para usar a GPU nova')
  })

  it('fica desabilitado quando fixo pela variável', async () => {
    const carregar = async () => ({ gpus, gpu_comfyui: '1', gpu_comfyui_fixa: true })
    const wrapper = montar(SeletorGpuComfyui, { props: { carregar, gravar: vi.fn() } })
    await flushPromises()
    const opcoes = wrapper.findAll('input[type="radio"]')
    expect(opcoes.every((o) => (o.element as { disabled: boolean }).disabled)).toBe(true)
    expect(wrapper.text()).toContain('GANGOY_GPU_COMFYUI')
  })
})
