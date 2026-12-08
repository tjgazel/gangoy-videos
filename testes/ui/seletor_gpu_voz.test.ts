// vozes-gratis · 4.4 · Seletor da GPU da voz na tela Sistema: "Automática (recomendada)" e uma
// opção por GPU; grava ao trocar; avisa quando a GPU escolhida é a mesma do ComfyUI.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import SeletorGpuVoz from '../../frontend/src/componentes/seletor_gpu_voz.vue'

const gpus = [
  { nome: 'GPU A', vram_total_gb: 12 },
  { nome: 'GPU B', vram_total_gb: 6 },
]
const AVISO = 'A voz vai dividir a placa com o ComfyUI; gerar imagem e voz ao mesmo tempo pode faltar memória.'

describe('seletor_gpu_voz', () => {
  it('lista "Automática" e as GPUs, marca a atual e grava ao trocar', async () => {
    const gravar = vi.fn(async () => undefined)
    const carregar = vi.fn(async () => ({ gpus, gpu_voz: 'auto', gpu_comfyui: '0' }))
    const wrapper = montar(SeletorGpuVoz, { props: { carregar, gravar } })
    await flushPromises()
    expect(wrapper.text()).toContain('GPU da voz')
    expect(wrapper.text()).toContain('Voz local (VoxCPM2) e checagem rodam na GPU escolhida. A troca vale na próxima síntese.')
    expect(wrapper.text()).toContain('Automática (recomendada)')
    const opcoes = wrapper.findAll('input[type="radio"]')
    expect(opcoes).toHaveLength(3)
    expect((opcoes[0].element as { checked: boolean }).checked).toBe(true)
    expect(wrapper.text()).not.toContain(AVISO)

    await opcoes[2].setValue(true)
    await flushPromises()
    expect(gravar).toHaveBeenCalledWith('1')
    expect(wrapper.text()).not.toContain(AVISO)
  })

  it('com a mesma GPU do ComfyUI, mostra o aviso de que a placa será dividida', async () => {
    const gravar = vi.fn(async () => undefined)
    const carregar = async () => ({ gpus, gpu_voz: 'auto', gpu_comfyui: '1' })
    const wrapper = montar(SeletorGpuVoz, { props: { carregar, gravar } })
    await flushPromises()
    expect(wrapper.find('[data-testid="gpu-voz-aviso"]').exists()).toBe(false)

    await wrapper.findAll('input[type="radio"]')[2].setValue(true)
    await flushPromises()
    expect(gravar).toHaveBeenCalledWith('1')
    const aviso = wrapper.find('[data-testid="gpu-voz-aviso"]')
    expect(aviso.exists()).toBe(true)
    expect(aviso.text()).toContain(AVISO)
  })

  it('já salva igual à do ComfyUI: o aviso aparece ao abrir', async () => {
    const carregar = async () => ({ gpus, gpu_voz: '0', gpu_comfyui: '0' })
    const wrapper = montar(SeletorGpuVoz, { props: { carregar, gravar: vi.fn() } })
    await flushPromises()
    expect(wrapper.text()).toContain(AVISO)
  })
})
