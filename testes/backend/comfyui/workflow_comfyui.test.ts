// kits-e-motores · D4 · Workflow de imagem do Z-Image Turbo bf16 (template oficial
// `image_z_image_turbo`), validado contra o esquema mínimo dos nós do core (fixture).
// O teste valida o formato estrutural — não precisa de ComfyUI real para rodar.
import { describe, expect, it } from 'vitest'
import { montar_workflow_imagem } from '../../../backend/comfyui/workflow_comfyui'
import { validar_grafo_comfyui } from '../../apoio/validar_grafo_comfyui'
import { obter_modelo } from '../../../backend/modelos/catalogo_modelos'

const BASE = {
  prompt: 'Cena de abertura com Ana',
  negativo: 'blurry, lowres',
  seed: 12345,
  largura: 1280,
  altura: 720,
}

type Grafo = Record<string, { class_type: string; inputs: Record<string, any> }>

function nos_da_classe(wf: Grafo, classe: string) {
  return Object.values(wf).filter((n) => n.class_type === classe)
}

describe('kits-e-motores 2.1 — workflow de imagem (Z-Image Turbo)', () => {
  it('Grafo confere com o esquema mínimo (classes, entradas obrigatórias e ligações)', () => {
    expect(validar_grafo_comfyui(montar_workflow_imagem(BASE))).toEqual([])
  })

  it('latente EmptySD3LatentImage em 1280x720 para um projeto 1280x720', () => {
    const wf = montar_workflow_imagem(BASE) as Grafo
    const [latente] = nos_da_classe(wf, 'EmptySD3LatentImage')
    expect(latente.inputs).toMatchObject({ width: 1280, height: 720, batch_size: 1 })
    expect(nos_da_classe(wf, 'EmptyLatentImage')).toHaveLength(0)
  })

  it('KSampler com 8 passos, cfg 1, res_multistep, simple, denoise 1 e o seed recebido', () => {
    const wf = montar_workflow_imagem(BASE) as Grafo
    const [ks] = nos_da_classe(wf, 'KSampler')
    expect(ks.inputs).toMatchObject({
      steps: 8, cfg: 1, sampler_name: 'res_multistep', scheduler: 'simple', denoise: 1, seed: 12345,
    })
  })

  // kits-e-motores · 4.8 · o arquivo do Z-Image vem do catálogo (kit `imagem`), não dos parâmetros; sem LoRA.
  it('modelo: UNETLoader (Z-Image do catálogo) → ModelSamplingAuraFlow (shift 3) → KSampler, sem LoRA', () => {
    const wf = montar_workflow_imagem(BASE) as Grafo
    const [unet] = nos_da_classe(wf, 'UNETLoader')
    expect(unet.inputs).toMatchObject({ unet_name: obter_modelo('z_image_turbo_bf16').arquivo, weight_dtype: 'default' })
    expect(unet.inputs.unet_name).toBe('z_image_turbo_bf16.safetensors')
    expect(Object.values(wf).filter((n) => /lora/i.test(n.class_type))).toHaveLength(0)
    const [aura] = nos_da_classe(wf, 'ModelSamplingAuraFlow')
    expect(aura.inputs.shift).toBe(3)
    expect(wf[aura.inputs.model[0]].class_type).toBe('UNETLoader')
    const [ks] = nos_da_classe(wf, 'KSampler')
    expect(wf[ks.inputs.model[0]].class_type).toBe('ModelSamplingAuraFlow')
  })

  it('CLIPLoader qwen_3_4b tipo lumina2 e VAELoader ae', () => {
    const wf = montar_workflow_imagem(BASE) as Grafo
    const [clip] = nos_da_classe(wf, 'CLIPLoader')
    expect(clip.inputs).toMatchObject({ clip_name: 'qwen_3_4b.safetensors', type: 'lumina2' })
    const [vae] = nos_da_classe(wf, 'VAELoader')
    expect(vae.inputs.vae_name).toBe('ae.safetensors')
  })

  it('positivo em CLIPTextEncode e negativo por ConditioningZeroOut do condicionamento', () => {
    const wf = montar_workflow_imagem(BASE) as Grafo
    const [ks] = nos_da_classe(wf, 'KSampler')
    const positivo = wf[ks.inputs.positive[0]]
    expect(positivo.class_type).toBe('CLIPTextEncode')
    expect(positivo.inputs.text).toContain('Ana')
    const negativo = wf[ks.inputs.negative[0]]
    expect(negativo.class_type).toBe('ConditioningZeroOut')
    expect(wf[negativo.inputs.conditioning[0]].class_type).toBe('CLIPTextEncode')
  })

  it('sem CheckpointLoaderSimple nem LoraLoader no grafo', () => {
    const wf = montar_workflow_imagem(BASE) as Grafo
    expect(nos_da_classe(wf, 'CheckpointLoaderSimple')).toHaveLength(0)
    expect(nos_da_classe(wf, 'LoraLoader')).toHaveLength(0)
  })

  it('o validador rejeita SaveImage ligado direto ao KSampler (LATENT)', () => {
    const wf = montar_workflow_imagem(BASE) as Grafo
    const [save] = nos_da_classe(wf, 'SaveImage')
    const id_ks = Object.keys(wf).find((k) => wf[k].class_type === 'KSampler')!
    save.inputs.images = [id_ks, 0]
    expect(validar_grafo_comfyui(wf).join(' ')).toContain('IMAGE')
  })
})
