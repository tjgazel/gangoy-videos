// movimento-real-comfyui · 4.1 · Workflows img2vid nativos do ComfyUI (D4 LTX, D5 Wan) e conta
// de quadros (D8). Módulo puro: só monta o JSON node-based de POST /prompt, sem I/O.

export type ModeloMovimento = 'ltx' | 'wan'

export const FPS_MOVIMENTO = 24

// D13 · distilled 0.9.6: passos e cfg ficam aqui para a tarefa 5.3 ajustar (reserva: 0.9.5).
export const LTX_PASSOS = 8
export const LTX_CFG = 1
export const LTX_CHECKPOINT = 'ltxv-2b-0.9.6-distilled-04-25.safetensors'
export const LTX_ENCODER = 't5xxl_fp8_e4m3fn_scaled.safetensors'
export const WAN_UNET = 'wan2.2_ti2v_5B_fp16.safetensors'
export const WAN_ENCODER = 'umt5_xxl_fp8_e4m3fn_scaled.safetensors'
export const WAN_VAE = 'wan2.2_vae.safetensors'

const LTX_TETO_QUADROS = 145 // 8k+1
const WAN_TETO_QUADROS = 121 // 4k+1

/**
 * D8 · `alvo = ceil(duração × 24)`; LTX usa o menor 8k+1 ≥ alvo (teto 145), Wan o menor 4k+1
 * (teto 121). `fator` (> 1) estica o clipe quando os quadros não cobrem a duração; senão é 1.
 */
export function quadros_movimento(
  modelo: ModeloMovimento,
  duracao_s: number,
): { quadros: number; fator: number } {
  const alvo = Math.ceil(duracao_s * FPS_MOVIMENTO)
  const passo = modelo === 'ltx' ? 8 : 4
  const teto = modelo === 'ltx' ? LTX_TETO_QUADROS : WAN_TETO_QUADROS
  const quadros = Math.min(teto, Math.ceil((alvo - 1) / passo) * passo + 1)
  const fator = duracao_s / (quadros / FPS_MOVIMENTO)
  return { quadros, fator: fator > 1 ? fator : 1 }
}

export interface ParamsMovimento {
  modelo: ModeloMovimento
  imagem: string       // nome no input do ComfyUI (ex.: `gangoy/<alias>_cena_1.png`, D6)
  prompt: string
  negativo: string
  seed: number
  quadros: number
  largura?: number     // LTX; padrão 960x544
  altura?: number
}

export const NEGATIVO_MOVIMENTO =
  'worst quality, low quality, blurry, jittery, flickering, distorted, deformed, warped face, inconsistent motion, frame blending, text, watermark'

export const RESOLUCOES_LTX = ['832x480', '960x544', '1216x704'] as const
export const RESOLUCAO_LTX_PADRAO = '960x544'

export function resolucao_ltx(valor: string | null): { largura: number; altura: number } {
  const v = (RESOLUCOES_LTX as readonly string[]).includes(valor ?? '') ? (valor as string) : RESOLUCAO_LTX_PADRAO
  const [largura, altura] = v.split('x').map(Number)
  return { largura, altura }
}

const salvar_webm = (imagens: [string, number]): Record<string, unknown> => ({
  class_type: 'SaveWEBM',
  inputs: { filename_prefix: 'gangoy/movimento', images: imagens, codec: 'vp9', fps: FPS_MOVIMENTO, crf: 16 },
})

function montar_ltx(p: ParamsMovimento): Record<string, unknown> {
  return {
    '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: LTX_CHECKPOINT } },
    '2': { class_type: 'CLIPLoader', inputs: { clip_name: LTX_ENCODER, type: 'ltxv' } },
    '3': { class_type: 'CLIPTextEncode', inputs: { text: p.prompt, clip: ['2', 0] } },
    '4': { class_type: 'CLIPTextEncode', inputs: { text: p.negativo, clip: ['2', 0] } },
    '5': { class_type: 'LoadImage', inputs: { image: p.imagem } },
    '6': {
      class_type: 'LTXVImgToVideo',
      inputs: {
        positive: ['3', 0], negative: ['4', 0], vae: ['1', 2], image: ['5', 0],
        width: p.largura ?? 960, height: p.altura ?? 544, length: p.quadros, batch_size: 1, strength: 1,
      },
    },
    '7': {
      class_type: 'LTXVConditioning',
      inputs: { positive: ['6', 0], negative: ['6', 1], frame_rate: FPS_MOVIMENTO },
    },
    '8': { class_type: 'KSamplerSelect', inputs: { sampler_name: 'euler' } },
    '9': {
      class_type: 'LTXVScheduler',
      inputs: {
        steps: LTX_PASSOS, max_shift: 2.05, base_shift: 0.95, stretch: true, terminal: 0.1,
        latent: ['6', 2],
      },
    },
    '10': {
      class_type: 'SamplerCustom',
      inputs: {
        model: ['1', 0], add_noise: true, noise_seed: p.seed, cfg: LTX_CFG,
        positive: ['7', 0], negative: ['7', 1], sampler: ['8', 0], sigmas: ['9', 0],
        latent_image: ['6', 2],
      },
    },
    '11': { class_type: 'VAEDecode', inputs: { samples: ['10', 0], vae: ['1', 2] } },
    '12': salvar_webm(['11', 0]),
  }
}

function montar_wan(p: ParamsMovimento): Record<string, unknown> {
  return {
    '1': { class_type: 'UNETLoader', inputs: { unet_name: WAN_UNET, weight_dtype: 'default' } },
    '2': { class_type: 'ModelSamplingSD3', inputs: { model: ['1', 0], shift: 8 } },
    '3': { class_type: 'CLIPLoader', inputs: { clip_name: WAN_ENCODER, type: 'wan' } },
    '4': { class_type: 'VAELoader', inputs: { vae_name: WAN_VAE } },
    '5': { class_type: 'CLIPTextEncode', inputs: { text: p.prompt, clip: ['3', 0] } },
    '6': { class_type: 'CLIPTextEncode', inputs: { text: p.negativo, clip: ['3', 0] } },
    '7': { class_type: 'LoadImage', inputs: { image: p.imagem } },
    '8': {
      class_type: 'Wan22ImageToVideoLatent',
      inputs: {
        vae: ['4', 0], width: 1280, height: 704, length: p.quadros, batch_size: 1,
        start_image: ['7', 0],
      },
    },
    '9': {
      class_type: 'KSampler',
      inputs: {
        model: ['2', 0], positive: ['5', 0], negative: ['6', 0], latent_image: ['8', 0],
        seed: p.seed, steps: 30, cfg: 5, sampler_name: 'uni_pc', scheduler: 'simple', denoise: 1,
      },
    },
    '10': { class_type: 'VAEDecode', inputs: { samples: ['9', 0], vae: ['4', 0] } },
    '11': salvar_webm(['10', 0]),
  }
}

export function montar_workflow_movimento(params: ParamsMovimento): Record<string, unknown> {
  return params.modelo === 'ltx' ? montar_ltx(params) : montar_wan(params)
}
