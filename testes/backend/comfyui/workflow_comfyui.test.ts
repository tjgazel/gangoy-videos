// F2 · T-2 · Workflows ComfyUI (design D-2):
//  - montar_workflow_imagem: estrutura node-based com seed, prompt, LoRA, dimensões
// O teste valida o formato estrutural — não precisa de ComfyUI real para rodar.
import { describe, expect, it } from 'vitest'
import { montar_workflow_imagem } from '../../../backend/comfyui/workflow_comfyui'
import { validar_grafo_comfyui } from '../../apoio/validar_grafo_comfyui'

const BASE = {
  prompt: 'Cena de abertura com Ana',
  negativo: 'blurry, lowres',
  seed: 12345,
  checkpoint: 'sdxl_base_1.0.safetensors',
  largura: 1344,
  altura: 768,
}

describe('imagem-real-por-cena 4.2 — workflow imagem (SDXL)', () => {
  it('o grafo sem LoRA passa na validação contra o esquema do core', () => {
    expect(validar_grafo_comfyui(montar_workflow_imagem(BASE))).toEqual([])
  })

  it('o grafo com LoRA passa na validação (lora_name, VAE do checkpoint)', () => {
    const wf = montar_workflow_imagem({ ...BASE, lora: 'anime.safetensors' }) as Record<string, any>
    expect(validar_grafo_comfyui(wf)).toEqual([])
    expect(wf['11'].inputs.lora_name).toBe('anime.safetensors')
    expect(wf['12'].inputs.vae).toEqual(['10', 2])
  })

  it('o validador rejeita SaveImage ligado direto ao KSampler (LATENT)', () => {
    const wf = montar_workflow_imagem(BASE) as Record<string, any>
    wf['9'].inputs.images = ['8', 0]
    expect(validar_grafo_comfyui(wf).join(' ')).toContain('IMAGE')
  })

  it('o validador rejeita LoraLoader com "name" em vez de "lora_name"', () => {
    const wf = montar_workflow_imagem({ ...BASE, lora: 'a.safetensors' }) as Record<string, any>
    wf['11'].inputs.name = wf['11'].inputs.lora_name
    delete wf['11'].inputs.lora_name
    expect(validar_grafo_comfyui(wf).join(' ')).toContain('lora_name')
  })

  it('usa o checkpoint, o negativo, o seed e as dimensões recebidos', () => {
    const wf = montar_workflow_imagem(BASE) as Record<string, any>
    expect(wf['10'].inputs.ckpt_name).toBe('sdxl_base_1.0.safetensors')
    expect(wf['7'].inputs.text).toBe('blurry, lowres')
    expect(wf['6'].inputs.text).toContain('Ana')
    expect(wf['8'].inputs.seed).toBe(12345)
    expect(wf['5'].inputs.width).toBe(1344)
    expect(wf['5'].inputs.height).toBe(768)
  })

  it('sem lora: LoraLoader ausente e consumidores no checkpoint loader', () => {
    const wf = montar_workflow_imagem(BASE) as Record<string, any>
    expect(wf['11']).toBeUndefined()
    expect(wf['8'].inputs.model).toEqual(['10', 0])
    expect(wf['6'].inputs.clip).toEqual(['10', 1])
    expect(wf['7'].inputs.clip).toEqual(['10', 1])
  })

  it('com lora: KSampler e CLIPTextEncode consomem a saída do LoraLoader', () => {
    const wf = montar_workflow_imagem({ ...BASE, lora: 'anime.safetensors' }) as Record<string, any>
    expect(wf['8'].inputs.model).toEqual(['11', 0])
    expect(wf['6'].inputs.clip).toEqual(['11', 1])
    expect(wf['7'].inputs.clip).toEqual(['11', 1])
  })
})
