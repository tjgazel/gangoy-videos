// kits-e-motores · 2.3 · D5 · Workflow img2vid do Wan 2.2 14B I2V (template `video_wan2_2_14B_i2v`
// com as LoRAs lightx2v de 4 passos), em dois estágios, só com nós do core do ComfyUI.
// Módulo puro: só monta o JSON node-based de POST /prompt, sem I/O.
import { obter_modelo } from '../modelos/catalogo_modelos'

// Único motor de vídeo; o valor `wan` gravado no projeto passa a significar o Wan 2.2 14B.
export type ModeloMovimento = 'wan'

export const FPS_MOVIMENTO = 16

const TETO_QUADROS = 81 // 4k+1
const LARGURA = 832
const ALTURA = 480
const PASSOS = 4
const TROCA_ESTAGIO = 2 // passos 0–2 no modelo de ruído alto, 2–4 no de ruído baixo
const SHIFT = 5

// Arquivos do kit `video_ia` (catálogo).
const arquivo = (id: string): string => obter_modelo(id).arquivo
const UNET_ALTO = 'wan22_i2v_high_noise_14b_fp8'
const UNET_BAIXO = 'wan22_i2v_low_noise_14b_fp8'
const LORA_ALTO = 'wan22_lightx2v_4steps_high_noise'
const LORA_BAIXO = 'wan22_lightx2v_4steps_low_noise'
const ENCODER = 'umt5_xxl_fp8'
const VAE = 'wan21_vae'

/**
 * `alvo = ceil(duração × 16)`; quadros = menor 4k+1 ≥ alvo, até 81. `fator` (> 1) estica o clipe
 * na conversão para mp4 quando os quadros não cobrem a duração da cena; senão é 1.
 */
export function quadros_movimento(duracao_s: number): { quadros: number; fator: number } {
  const alvo = Math.ceil(duracao_s * FPS_MOVIMENTO)
  const quadros = Math.min(TETO_QUADROS, Math.ceil((alvo - 1) / 4) * 4 + 1)
  const fator = duracao_s / (quadros / FPS_MOVIMENTO)
  return { quadros, fator: fator > 1 ? fator : 1 }
}

export interface ParamsMovimento {
  modelo: ModeloMovimento
  imagem: string       // nome no input do ComfyUI (ex.: `gangoy/<alias>_cena_1.png`)
  prompt: string
  negativo: string
  seed: number
  quadros: number
}

export const NEGATIVO_MOVIMENTO =
  'worst quality, low quality, blurry, jittery, flickering, distorted, deformed, warped face, inconsistent motion, frame blending, text, watermark'

const salvar_webm = (imagens: [string, number]): Record<string, unknown> => ({
  class_type: 'SaveWEBM',
  inputs: { filename_prefix: 'gangoy/movimento', images: imagens, codec: 'vp9', fps: FPS_MOVIMENTO, crf: 16 },
})

const amostrador = (
  modelo: string, latente: [string, number], alto: boolean, seed: number,
): Record<string, unknown> => ({
  class_type: 'KSamplerAdvanced',
  inputs: {
    model: [modelo, 0], positive: ['9', 0], negative: ['9', 1], latent_image: latente,
    add_noise: alto ? 'enable' : 'disable', noise_seed: seed, steps: PASSOS, cfg: 1,
    sampler_name: 'euler', scheduler: 'simple',
    start_at_step: alto ? 0 : TROCA_ESTAGIO, end_at_step: alto ? TROCA_ESTAGIO : PASSOS,
    return_with_leftover_noise: alto ? 'enable' : 'disable',
  },
})

export function montar_workflow_movimento(p: ParamsMovimento): Record<string, unknown> {
  return {
    '1': { class_type: 'UNETLoader', inputs: { unet_name: arquivo(UNET_ALTO), weight_dtype: 'default' } },
    '2': { class_type: 'UNETLoader', inputs: { unet_name: arquivo(UNET_BAIXO), weight_dtype: 'default' } },
    '3': { class_type: 'LoraLoaderModelOnly', inputs: { model: ['1', 0], lora_name: arquivo(LORA_ALTO), strength_model: 1 } },
    '4': { class_type: 'LoraLoaderModelOnly', inputs: { model: ['2', 0], lora_name: arquivo(LORA_BAIXO), strength_model: 1 } },
    '5': { class_type: 'ModelSamplingSD3', inputs: { model: ['3', 0], shift: SHIFT } },
    '6': { class_type: 'ModelSamplingSD3', inputs: { model: ['4', 0], shift: SHIFT } },
    '7': { class_type: 'CLIPLoader', inputs: { clip_name: arquivo(ENCODER), type: 'wan' } },
    '8': { class_type: 'VAELoader', inputs: { vae_name: arquivo(VAE) } },
    '9': {
      class_type: 'WanImageToVideo',
      inputs: {
        positive: ['10', 0], negative: ['11', 0], vae: ['8', 0], width: LARGURA, height: ALTURA,
        length: p.quadros, batch_size: 1, start_image: ['12', 0],
      },
    },
    '10': { class_type: 'CLIPTextEncode', inputs: { text: p.prompt, clip: ['7', 0] } },
    '11': { class_type: 'CLIPTextEncode', inputs: { text: p.negativo, clip: ['7', 0] } },
    '12': { class_type: 'LoadImage', inputs: { image: p.imagem } },
    '13': amostrador('5', ['9', 2], true, p.seed),
    '14': amostrador('6', ['13', 0], false, p.seed),
    '15': { class_type: 'VAEDecode', inputs: { samples: ['14', 0], vae: ['8', 0] } },
    '16': salvar_webm(['15', 0]),
  }
}
