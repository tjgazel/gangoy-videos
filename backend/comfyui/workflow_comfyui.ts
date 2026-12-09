// F2 · T-2 · Workflows ComfyUI (design D-2): monta o JSON node-based que o
// ComfyUI aceita em POST /prompt. A estrutura é o formato do próprio ComfyUI
// — object keyed by node ID (strings numéricas), cada value com
// `class_type` e `inputs`.
//
// Aqui só há o workflow de imagem (text2img). Vídeo: ver o comentário no fim do arquivo.

export interface ParamsImagem {
  prompt: string                  // prompt positivo da cena (montado por prompt_cena)
  negativo: string                // prompt negativo
  seed: number
  checkpoint: string              // nome do .safetensors em models/checkpoints
  largura: number
  altura: number
  lora?: string | null            // nome do arquivo .safetensors (ou null)
}

/**
 * Constrói o workflow text2img (SDXL) para gerar a imagem de uma cena (D8). Grafo conferido
 * contra o esquema dos nós do core: VAEDecode entre o KSampler e o SaveImage, `lora_name` no
 * LoraLoader. O campo `lora` é opcional: ausente/null → sem LoraLoader.
 */
export function montar_workflow_imagem(params: ParamsImagem): Record<string, unknown> {
  const nodes: Record<string, unknown> = {
    // Node 10: carregador de checkpoint (saídas: MODEL, CLIP, VAE)
    '10': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: params.checkpoint } },
    // Node 5: latente vazio (dimensões vindas dos parâmetros)
    '5':  { class_type: 'EmptyLatentImage', inputs: { width: params.largura, height: params.altura, batch_size: 1 } },
    // Node 6: prompt positivo
    '6':  { class_type: 'CLIPTextEncode', inputs: { text: params.prompt, clip: ['10', 1] } },
    // Node 7: prompt negativo
    '7':  { class_type: 'CLIPTextEncode', inputs: { text: params.negativo, clip: ['10', 1] } },
    // Node 8: KSampler (geração)
    '8':  {
      class_type: 'KSampler',
      inputs: {
        seed: params.seed,
        steps: 25,
        cfg: 6.5,
        sampler_name: 'dpmpp_2m',
        scheduler: 'karras',
        denoise: 1.0,
        model:        ['10', 0],
        positive:     ['6',  0],
        negative:     ['7',  0],
        latent_image: ['5',  0],
      },
    },
    // Node 12: decodifica o latente em imagem com o VAE do checkpoint
    '12': { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['10', 2] } },
    // Node 9: salvar imagem
    '9':  { class_type: 'SaveImage', inputs: { filename_prefix: 'cena', images: ['12', 0] } },
  }

  // Node 11: LoraLoader (opcional — adicionado apenas quando fornecido)
  if (params.lora) {
    nodes['11'] = {
      class_type: 'LoraLoader',
      inputs: {
        lora_name: params.lora,
        strength_model: 1.0,
        strength_clip:  1.0,
        model: ['10', 0],
        clip:  ['10', 1],
      },
    }

    // Re-wire: com LoRA ativo, o KSampler e os CLIPTextEncode consomem a
    // saída do LoraLoader (nó 11), não mais o checkpoint loader (nó 10).
    const kSampler = nodes['8'] as Record<string, any>
    kSampler.inputs.model = ['11', 0]
    const positivo = nodes['6'] as Record<string, any>
    positivo.inputs.clip = ['11', 1]
    const negativo = nodes['7'] as Record<string, any>
    negativo.inputs.clip = ['11', 1]
  }

  return nodes
}

// O workflow de vídeo (img2vid) foi removido: era inválido para o ComfyUI real. O img2vid real
// será reescrito na change 9 (movimento-real-comfyui). O vídeo atual é Ken Burns, via ffmpeg.
