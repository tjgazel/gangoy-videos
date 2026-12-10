// F2 · T-2 · Workflows ComfyUI (design D-2): monta o JSON node-based que o
// ComfyUI aceita em POST /prompt. A estrutura é o formato do próprio ComfyUI
// — object keyed by node ID (strings numéricas), cada value com
// `class_type` e `inputs`.
//
// Aqui só há o workflow de imagem (text2img). Vídeo: ver workflow_movimento.ts.

import { obter_modelo } from '../modelos/catalogo_modelos'

export interface ParamsImagem {
  prompt: string                  // prompt positivo da cena (montado por prompt_cena)
  negativo: string                // prompt negativo (montado, mas fora do grafo: cfg 1 + ConditioningZeroOut)
  seed: number
  largura: number
  altura: number
}

/**
 * kits-e-motores · D4 · Workflow text2img do Z-Image Turbo bf16 (template oficial
 * `image_z_image_turbo`), só com nós do core: UNETLoader → ModelSamplingAuraFlow(shift 3) →
 * KSampler(8 passos, cfg 1, res_multistep, simple); CLIPLoader(qwen_3_4b, lumina2); VAELoader(ae);
 * negativo = ConditioningZeroOut do positivo; EmptySD3LatentImage na resolução do projeto.
 * 4.8 · Os arquivos (Z-Image, Qwen, VAE) vêm do catálogo do kit `imagem`; sem LoRA.
 */
export function montar_workflow_imagem(params: ParamsImagem): Record<string, unknown> {
  return {
    // Node 1: modelo de difusão (saída: MODEL)
    '1':  { class_type: 'UNETLoader', inputs: { unet_name: obter_modelo('z_image_turbo_bf16').arquivo, weight_dtype: 'default' } },
    // Node 2: codificador de texto Qwen 3 4B (saída: CLIP)
    '2':  { class_type: 'CLIPLoader', inputs: { clip_name: obter_modelo('qwen_3_4b').arquivo, type: 'lumina2' } },
    // Node 3: VAE (saída: VAE)
    '3':  { class_type: 'VAELoader', inputs: { vae_name: obter_modelo('z_image_ae').arquivo } },
    // Node 4: amostragem AuraFlow (shift 3, como no template)
    '4':  { class_type: 'ModelSamplingAuraFlow', inputs: { model: ['1', 0], shift: 3 } },
    // Node 5: latente vazio na resolução do projeto
    '5':  { class_type: 'EmptySD3LatentImage', inputs: { width: params.largura, height: params.altura, batch_size: 1 } },
    // Node 6: prompt positivo
    '6':  { class_type: 'CLIPTextEncode', inputs: { text: params.prompt, clip: ['2', 0] } },
    // Node 7: negativo zerado (com cfg 1 o texto negativo não teria efeito)
    '7':  { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['6', 0] } },
    // Node 8: KSampler (geração)
    '8':  {
      class_type: 'KSampler',
      inputs: {
        seed: params.seed,
        steps: 8,
        cfg: 1,
        sampler_name: 'res_multistep',
        scheduler: 'simple',
        denoise: 1,
        model:        ['4', 0],
        positive:     ['6', 0],
        negative:     ['7', 0],
        latent_image: ['5', 0],
      },
    },
    // Node 12: decodifica o latente em imagem
    '12': { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['3', 0] } },
    // Node 9: salvar imagem
    '9':  { class_type: 'SaveImage', inputs: { filename_prefix: 'cena', images: ['12', 0] } },
  }
}
