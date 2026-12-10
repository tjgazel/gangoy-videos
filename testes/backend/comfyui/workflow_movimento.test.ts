// kits-e-motores · 2.3 · Grafo img2vid do Wan 2.2 14B em dois estágios (D5), quadros a 16 fps e
// negativo de vídeo (spec movimento-ia).
import { describe, expect, it } from 'vitest'
import {
  FPS_MOVIMENTO, NEGATIVO_MOVIMENTO, montar_workflow_movimento, quadros_movimento,
} from '../../../backend/comfyui/workflow_movimento'
import { montar_args_conversao } from '../../../backend/midia/conversao_movimento'
import { validar_grafo_comfyui } from '../../apoio/validar_grafo_comfyui'

type No = { class_type: string; inputs: Record<string, unknown> }
type Grafo = Record<string, No>

const base = { modelo: 'wan' as const, imagem: 'gangoy/p_cena_1.png', prompt: 'um gato', negativo: NEGATIVO_MOVIMENTO, seed: 42 }

function da_classe(wf: Grafo, classe: string): No[] {
  return Object.values(wf).filter((n) => n.class_type === classe)
}

function ligacoes_validas(wf: Grafo): void {
  for (const no of Object.values(wf)) {
    for (const valor of Object.values(no.inputs)) {
      if (Array.isArray(valor) && valor.length === 2 && typeof valor[0] === 'string') {
        expect(wf[valor[0]], `ligação para o nó ${valor[0]}`).toBeDefined()
      }
    }
  }
}

describe('Workflow de vídeo Wan 2.2 14B', () => {
  it('Grafo Wan 14B válido (cena de 5 s)', () => {
    const { quadros } = quadros_movimento(5)
    expect(quadros).toBe(81)
    const wf = montar_workflow_movimento({ ...base, quadros }) as Grafo

    expect(validar_grafo_comfyui(wf)).toEqual([])
    ligacoes_validas(wf)

    const unets = da_classe(wf, 'UNETLoader').map((n) => n.inputs.unet_name)
    expect(unets).toEqual(expect.arrayContaining([
      'wan2.2_i2v_high_noise_14B_fp8_scaled.safetensors',
      'wan2.2_i2v_low_noise_14B_fp8_scaled.safetensors',
    ]))
    expect(unets).toHaveLength(2)
    const loras = da_classe(wf, 'LoraLoaderModelOnly')
    expect(loras.map((n) => n.inputs.lora_name)).toEqual(expect.arrayContaining([
      'wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors',
      'wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors',
    ]))
    expect(loras.every((n) => n.inputs.strength_model === 1)).toBe(true)
    expect(da_classe(wf, 'ModelSamplingSD3').map((n) => n.inputs.shift)).toEqual([5, 5])
    expect(da_classe(wf, 'CLIPLoader')[0].inputs).toMatchObject({ clip_name: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors', type: 'wan' })
    expect(da_classe(wf, 'VAELoader')[0].inputs.vae_name).toBe('wan_2.1_vae.safetensors')
    expect(da_classe(wf, 'LoadImage')[0].inputs.image).toBe(base.imagem)
    expect(da_classe(wf, 'WanImageToVideo')[0].inputs).toMatchObject({ width: 832, height: 480, length: 81, batch_size: 1 })

    const [alto, baixo] = da_classe(wf, 'KSamplerAdvanced').sort(
      (a, b) => (a.inputs.start_at_step as number) - (b.inputs.start_at_step as number),
    )
    const comum = { steps: 4, cfg: 1, sampler_name: 'euler', scheduler: 'simple' }
    expect(alto.inputs).toMatchObject({
      ...comum, add_noise: 'enable', noise_seed: 42, start_at_step: 0, end_at_step: 2, return_with_leftover_noise: 'enable',
    })
    expect(baixo.inputs).toMatchObject({
      ...comum, add_noise: 'disable', start_at_step: 2, end_at_step: 4, return_with_leftover_noise: 'disable',
    })
    // O 2º estágio continua o latente do 1º; cada um usa o seu modelo (alto → baixo).
    const id_alto = Object.entries(wf).find(([, n]) => n === alto)![0]
    expect(baixo.inputs.latent_image).toEqual([id_alto, 0])
    const unet_de = (ref: unknown): unknown => {
      let no = wf[(ref as [string, number])[0]]
      while (no.class_type !== 'UNETLoader') no = wf[(no.inputs.model as [string, number])[0]]
      return no.inputs.unet_name
    }
    expect(unet_de(alto.inputs.model)).toMatch(/high_noise/)
    expect(unet_de(baixo.inputs.model)).toMatch(/low_noise/)

    expect(da_classe(wf, 'SaveWEBM')[0].inputs.fps).toBe(16)
  })

  it('Cena mais longa que o clipe (6 s → 81 quadros e a conversão estica para 6 s)', () => {
    const { quadros, fator } = quadros_movimento(6)
    expect(quadros).toBe(81)
    expect(fator).toBeCloseTo(6 / (81 / FPS_MOVIMENTO), 4)
    const args = montar_args_conversao({ entrada: 'a.webm', saida: 'b.mp4', duracao_s: 6, fator, largura: 1280, altura: 720 })
    const vf = args[args.indexOf('-vf') + 1]
    expect(vf).toContain(`setpts=${Number(fator.toFixed(4))}*PTS`)
    expect(args[args.indexOf('-t') + 1]).toBe('6')
    // 81 quadros a 16 fps × fator cobrem os 6 s da cena.
    expect((quadros / FPS_MOVIMENTO) * fator).toBeCloseTo(6, 3)
  })

  it('quadros 4k+1 a 16 fps: 3 s → 49, 4 s → 65, 5 s → 81 sem esticar', () => {
    expect(FPS_MOVIMENTO).toBe(16)
    expect(quadros_movimento(3)).toEqual({ quadros: 49, fator: 1 })
    expect(quadros_movimento(4)).toEqual({ quadros: 65, fator: 1 })
    expect(quadros_movimento(5)).toEqual({ quadros: 81, fator: 1 })
  })
})

describe('Negativo de vídeo', () => {
  it('o CLIPTextEncode do negativo recebe NEGATIVO_MOVIMENTO e o positivo o prompt da cena', () => {
    const wf = montar_workflow_movimento({ ...base, quadros: 81 }) as Grafo
    const i2v = da_classe(wf, 'WanImageToVideo')[0].inputs
    const texto = (ref: unknown): unknown => wf[(ref as [string, number])[0]].inputs.text
    expect(texto(i2v.negative)).toBe(NEGATIVO_MOVIMENTO)
    expect(texto(i2v.positive)).toBe('um gato')
  })
})
