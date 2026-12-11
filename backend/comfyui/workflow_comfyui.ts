// F2 · T-2 · Workflows ComfyUI (design D-2): monta o JSON node-based que o
// ComfyUI aceita em POST /prompt. A estrutura é o formato do próprio ComfyUI
// — object keyed by node ID (strings numéricas), cada value com
// `class_type` e `inputs`.
//
// Aqui só há o workflow de imagem (um só para toda imagem do app). Vídeo: ver workflow_movimento.ts.

import { obter_modelo } from '../modelos/catalogo_modelos'

// referencias-visuais · 1.4 · Nomes dos arquivos do kit `imagem`, lidos do catálogo (sem duplicar).
const ARQUIVO_KLEIN = obter_modelo('flux2_klein_4b_fp8').arquivo
const ARQUIVO_QWEN = obter_modelo('qwen_3_4b').arquivo
const ARQUIVO_VAE = obter_modelo('flux2_vae').arquivo

export const MAX_REFERENCIAS_GRAFO = 4

export interface ParamsImagem {
  prompt: string                  // prompt positivo da cena (montado por prompt_cena)
  negativo: string                // prompt negativo (montado, mas fora do grafo: cfg 1 + ConditioningZeroOut)
  seed: number
  largura: number
  altura: number
  referencias?: string[]          // nomes dos arquivos já enviados ao ComfyUI (0 a 4), na ordem da legenda
}

/**
 * referencias-visuais · D8 · Grafo único do FLUX.2 klein 4B fp8 (templates oficiais
 * `image_flux2_klein_text_to_image` e `image_flux2_klein_image_edit_4b_distilled`), só com nós do core:
 * UNETLoader · CLIPLoader(qwen_3_4b, flux2) · VAELoader(flux2-vae) · CLIPTextEncode + ConditioningZeroOut
 * (negativo) · por referência LoadImage → ImageScaleToTotalPixels(1 MP) → VAEEncode → ReferenceLatent,
 * em cadeia no positivo e no negativo · EmptyFlux2LatentImage · Flux2Scheduler(4 passos) · KSamplerSelect(euler)
 * · RandomNoise · CFGGuider(cfg 1) · SamplerCustomAdvanced → VAEDecode → SaveImage.
 */
export function montar_workflow_imagem(params: ParamsImagem): Record<string, unknown> {
  const referencias = params.referencias ?? []
  if (referencias.length > MAX_REFERENCIAS_GRAFO) {
    throw new Error(`O grafo aceita no máximo ${MAX_REFERENCIAS_GRAFO} referências.`)
  }
  const grafo: Record<string, unknown> = {
    '1':  { class_type: 'UNETLoader', inputs: { unet_name: ARQUIVO_KLEIN, weight_dtype: 'default' } },
    '2':  { class_type: 'CLIPLoader', inputs: { clip_name: ARQUIVO_QWEN, type: 'flux2' } },
    '3':  { class_type: 'VAELoader', inputs: { vae_name: ARQUIVO_VAE } },
    '4':  { class_type: 'CLIPTextEncode', inputs: { text: params.prompt, clip: ['2', 0] } },
    // negativo zerado (com cfg 1 o texto negativo não teria efeito)
    '5':  { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['4', 0] } },
  }
  // Cadeia de referências: cada uma entra no positivo e no negativo.
  let positivo: [string, number] = ['4', 0]
  let negativo: [string, number] = ['5', 0]
  referencias.forEach((arquivo, i) => {
    const base = 20 + i * 10
    const [carga, escala, codifica, ref_pos, ref_neg] = [1, 2, 3, 4, 5].map((n) => String(base + n))
    grafo[carga] = { class_type: 'LoadImage', inputs: { image: arquivo } }
    grafo[escala] = {
      class_type: 'ImageScaleToTotalPixels',
      inputs: { image: [carga, 0], upscale_method: 'nearest-exact', megapixels: 1, resolution_steps: 1 },
    }
    grafo[codifica] = { class_type: 'VAEEncode', inputs: { pixels: [escala, 0], vae: ['3', 0] } }
    grafo[ref_pos] = { class_type: 'ReferenceLatent', inputs: { conditioning: positivo, latent: [codifica, 0] } }
    grafo[ref_neg] = { class_type: 'ReferenceLatent', inputs: { conditioning: negativo, latent: [codifica, 0] } }
    positivo = [ref_pos, 0]
    negativo = [ref_neg, 0]
  })
  return {
    ...grafo,
    '6':  { class_type: 'EmptyFlux2LatentImage', inputs: { width: params.largura, height: params.altura, batch_size: 1 } },
    '7':  { class_type: 'Flux2Scheduler', inputs: { steps: 4, width: params.largura, height: params.altura } },
    '8':  { class_type: 'KSamplerSelect', inputs: { sampler_name: 'euler' } },
    '9':  { class_type: 'RandomNoise', inputs: { noise_seed: params.seed } },
    '10': { class_type: 'CFGGuider', inputs: { model: ['1', 0], positive: positivo, negative: negativo, cfg: 1 } },
    '11': {
      class_type: 'SamplerCustomAdvanced',
      inputs: { noise: ['9', 0], guider: ['10', 0], sampler: ['8', 0], sigmas: ['7', 0], latent_image: ['6', 0] },
    },
    '12': { class_type: 'VAEDecode', inputs: { samples: ['11', 0], vae: ['3', 0] } },
    '13': { class_type: 'SaveImage', inputs: { filename_prefix: 'cena', images: ['12', 0] } },
  }
}
