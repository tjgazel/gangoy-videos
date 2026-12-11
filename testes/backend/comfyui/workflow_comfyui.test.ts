// referencias-visuais · 1.1 · Grafo único de imagem (FLUX.2 klein 4B fp8, template oficial
// `image_flux2_klein_image_edit_4b_distilled`), com 0 a 4 referências, validado contra o esquema
// mínimo dos nós do core (fixture). Não precisa de ComfyUI real para rodar.
import { describe, expect, it } from 'vitest'
import { montar_workflow_imagem } from '../../../backend/comfyui/workflow_comfyui'
import { validar_grafo_comfyui } from '../../apoio/validar_grafo_comfyui'

const BASE = {
  prompt: 'Cena de abertura com Ana',
  negativo: 'blurry, lowres',
  seed: 12345,
  largura: 1280,
  altura: 720,
}

const ARQUIVOS = ['ana_ficha_1.png', 'leo_ficha_2.png', 'cabana_ficha_3.png', 'mala_ficha_4.png']

type Grafo = Record<string, { class_type: string; inputs: Record<string, any> }>

function nos_da_classe(wf: Grafo, classe: string) {
  return Object.values(wf).filter((n) => n.class_type === classe)
}

function montar(n_referencias: number, extra: Partial<typeof BASE> = {}): Grafo {
  return montar_workflow_imagem({ ...BASE, ...extra, referencias: ARQUIVOS.slice(0, n_referencias) }) as Grafo
}

// Desce a cadeia de ReferenceLatent a partir de uma ponta e devolve as classes até o CLIPTextEncode/ZeroOut.
function cadeia(wf: Grafo, ponta: [string, number]): string[] {
  const classes: string[] = []
  let atual = wf[ponta[0]]
  while (atual.class_type === 'ReferenceLatent') {
    classes.push(atual.class_type)
    atual = wf[atual.inputs.conditioning[0]]
  }
  classes.push(atual.class_type)
  return classes
}

describe('referencias-visuais 1.1 — grafo único de imagem (FLUX.2 klein 4B)', () => {
  it.each([0, 1, 4])('grafo confere com o esquema mínimo com %i referência(s)', (n) => {
    expect(validar_grafo_comfyui(montar(n))).toEqual([])
  })

  it('sem o campo referencias o grafo é o de 0 referências', () => {
    const wf = montar_workflow_imagem(BASE) as Grafo
    expect(validar_grafo_comfyui(wf)).toEqual([])
    expect(nos_da_classe(wf, 'LoadImage')).toHaveLength(0)
  })

  it('UNETLoader no arquivo do klein, CLIPLoader qwen_3_4b tipo flux2 e VAELoader flux2-vae', () => {
    const wf = montar(0)
    const [unet] = nos_da_classe(wf, 'UNETLoader')
    expect(unet.inputs).toMatchObject({ unet_name: 'flux-2-klein-4b-fp8.safetensors', weight_dtype: 'default' })
    const [clip] = nos_da_classe(wf, 'CLIPLoader')
    expect(clip.inputs).toMatchObject({ clip_name: 'qwen_3_4b.safetensors', type: 'flux2' })
    const [vae] = nos_da_classe(wf, 'VAELoader')
    expect(vae.inputs.vae_name).toBe('flux2-vae.safetensors')
    expect(Object.values(wf).filter((n) => /lora|checkpoint/i.test(n.class_type))).toHaveLength(0)
  })

  it('4 passos, cfg 1, euler e o seed recebido', () => {
    const wf = montar(0)
    const [sch] = nos_da_classe(wf, 'Flux2Scheduler')
    expect(sch.inputs.steps).toBe(4)
    const [guia] = nos_da_classe(wf, 'CFGGuider')
    expect(guia.inputs.cfg).toBe(1)
    const [amostrador] = nos_da_classe(wf, 'KSamplerSelect')
    expect(amostrador.inputs.sampler_name).toBe('euler')
    const [ruido] = nos_da_classe(wf, 'RandomNoise')
    expect(ruido.inputs.noise_seed).toBe(12345)
    const [sca] = nos_da_classe(wf, 'SamplerCustomAdvanced')
    expect(wf[sca.inputs.noise[0]].class_type).toBe('RandomNoise')
    expect(wf[sca.inputs.guider[0]].class_type).toBe('CFGGuider')
    expect(wf[sca.inputs.sampler[0]].class_type).toBe('KSamplerSelect')
    expect(wf[sca.inputs.sigmas[0]].class_type).toBe('Flux2Scheduler')
    expect(wf[sca.inputs.latent_image[0]].class_type).toBe('EmptyFlux2LatentImage')
  })

  it.each([
    [1280, 720],
    [1920, 1088],
    [832, 1216],
  ])('latente e agendador em %ix%i', (largura, altura) => {
    const wf = montar(0, { largura, altura })
    const [latente] = nos_da_classe(wf, 'EmptyFlux2LatentImage')
    expect(latente.inputs).toMatchObject({ width: largura, height: altura, batch_size: 1 })
    const [sch] = nos_da_classe(wf, 'Flux2Scheduler')
    expect(sch.inputs).toMatchObject({ width: largura, height: altura })
  })

  it('positivo em CLIPTextEncode e negativo por ConditioningZeroOut do positivo, sem referência', () => {
    const wf = montar(0)
    const [guia] = nos_da_classe(wf, 'CFGGuider')
    const positivo = wf[guia.inputs.positive[0]]
    expect(positivo.class_type).toBe('CLIPTextEncode')
    expect(positivo.inputs.text).toContain('Ana')
    const negativo = wf[guia.inputs.negative[0]]
    expect(negativo.class_type).toBe('ConditioningZeroOut')
    expect(wf[negativo.inputs.conditioning[0]]).toBe(positivo)
    expect(nos_da_classe(wf, 'ReferenceLatent')).toHaveLength(0)
  })

  it.each([1, 4])('com %i referência(s): um LoadImage→escala 1 MP→VAEEncode por referência', (n) => {
    const wf = montar(n)
    const imagens = nos_da_classe(wf, 'LoadImage')
    expect(imagens.map((i) => i.inputs.image)).toEqual(ARQUIVOS.slice(0, n))
    expect(nos_da_classe(wf, 'ImageScaleToTotalPixels')).toHaveLength(n)
    expect(nos_da_classe(wf, 'VAEEncode')).toHaveLength(n)
    for (const escala of nos_da_classe(wf, 'ImageScaleToTotalPixels')) {
      expect(escala.inputs.megapixels).toBe(1)
      expect(wf[escala.inputs.image[0]].class_type).toBe('LoadImage')
    }
    for (const cod of nos_da_classe(wf, 'VAEEncode')) {
      expect(wf[cod.inputs.pixels[0]].class_type).toBe('ImageScaleToTotalPixels')
      expect(wf[cod.inputs.vae[0]].class_type).toBe('VAELoader')
    }
  })

  it('cadeia de ReferenceLatent no positivo e no negativo, na ordem das referências', () => {
    const wf = montar(4)
    const [guia] = nos_da_classe(wf, 'CFGGuider')
    expect(cadeia(wf, guia.inputs.positive)).toEqual([...Array(4).fill('ReferenceLatent'), 'CLIPTextEncode'])
    expect(cadeia(wf, guia.inputs.negative)).toEqual([...Array(4).fill('ReferenceLatent'), 'ConditioningZeroOut'])
    // a primeira referência fica mais perto do texto: o último elo da cadeia usa a última imagem
    const arquivo_do_elo = (ponta: [string, number]): string[] => {
      const arquivos: string[] = []
      let atual = wf[ponta[0]]
      while (atual.class_type === 'ReferenceLatent') {
        const cod = wf[atual.inputs.latent[0]]
        const escala = wf[cod.inputs.pixels[0]]
        arquivos.push(wf[escala.inputs.image[0]].inputs.image)
        atual = wf[atual.inputs.conditioning[0]]
      }
      return arquivos.reverse()
    }
    expect(arquivo_do_elo(guia.inputs.positive)).toEqual(ARQUIVOS)
    expect(arquivo_do_elo(guia.inputs.negative)).toEqual(ARQUIVOS)
  })

  it('nenhum nó do grafo antigo', () => {
    const wf = montar(4)
    for (const classe of ['ModelSamplingAuraFlow', 'EmptySD3LatentImage', 'KSampler']) {
      expect(nos_da_classe(wf, classe)).toHaveLength(0)
    }
  })

  it('o validador rejeita SaveImage ligado direto ao latente (LATENT)', () => {
    const wf = montar(0)
    const [save] = nos_da_classe(wf, 'SaveImage')
    const id_sca = Object.keys(wf).find((k) => wf[k].class_type === 'SamplerCustomAdvanced')!
    save.inputs.images = [id_sca, 0]
    expect(validar_grafo_comfyui(wf).join(' ')).toContain('IMAGE')
  })
})
