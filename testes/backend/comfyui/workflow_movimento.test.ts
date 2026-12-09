// movimento-real-comfyui · 4.1 · Quadros e grafos img2vid (LTX e Wan), D4, D5 e D8.
import { describe, expect, it } from 'vitest'
import { montar_workflow_movimento, quadros_movimento, resolucao_ltx } from '../../../backend/comfyui/workflow_movimento'

type No = { class_type: string; inputs: Record<string, unknown> }

const base = { imagem: 'gangoy/p_cena_1.png', prompt: 'um gato', negativo: 'borrado', seed: 42 }

function nos(wf: Record<string, unknown>): Array<[string, No]> {
  return Object.entries(wf) as Array<[string, No]>
}

function achar(wf: Record<string, unknown>, classe: string): No {
  const no = nos(wf).find(([, n]) => n.class_type === classe)
  if (!no) throw new Error(`nó ${classe} ausente`)
  return no[1]
}

function ligacoes_validas(wf: Record<string, unknown>): void {
  for (const [, no] of nos(wf)) {
    for (const valor of Object.values(no.inputs)) {
      if (Array.isArray(valor) && valor.length === 2 && typeof valor[0] === 'string') {
        expect(wf[valor[0]], `ligação para o nó ${valor[0]}`).toBeDefined()
      }
    }
  }
}

describe('quadros_movimento', () => {
  it('LTX 4 s → 97 quadros, fator 1', () => {
    expect(quadros_movimento('ltx', 4)).toEqual({ quadros: 97, fator: 1 })
  })
  it('LTX 6 s → 145 quadros (teto), fator 1', () => {
    expect(quadros_movimento('ltx', 6)).toEqual({ quadros: 145, fator: 1 })
  })
  it('Wan 6 s → 121 quadros (teto), fator ≈ 1,19', () => {
    const r = quadros_movimento('wan', 6)
    expect(r.quadros).toBe(121)
    expect(r.fator).toBeCloseTo(1.19, 2)
  })
  it('Wan 4 s → 97 quadros, fator 1', () => {
    expect(quadros_movimento('wan', 4)).toEqual({ quadros: 97, fator: 1 })
  })
})

describe('montar_workflow_movimento', () => {
  it('LTX: contém os nós de D4 e todas as ligações apontam para nós existentes', () => {
    const wf = montar_workflow_movimento({ modelo: 'ltx', ...base, quadros: 97 })
    for (const c of ['CheckpointLoaderSimple', 'CLIPLoader', 'LTXVImgToVideo', 'LTXVConditioning',
      'LTXVScheduler', 'SamplerCustom', 'VAEDecode', 'SaveWEBM', 'LoadImage']) {
      expect(() => achar(wf, c), c).not.toThrow()
    }
    expect(achar(wf, 'CLIPLoader').inputs.type).toBe('ltxv')
    expect(achar(wf, 'LTXVImgToVideo').inputs.length).toBe(97)
    expect(achar(wf, 'LTXVImgToVideo').inputs).toMatchObject({ width: 960, height: 544 })
    expect(achar(wf, 'LTXVScheduler').inputs.steps).toBe(8)
    expect(achar(wf, 'SamplerCustom').inputs).toMatchObject({ cfg: 1, noise_seed: 42 })
    expect(achar(wf, 'LoadImage').inputs.image).toBe(base.imagem)
    ligacoes_validas(wf)
  })

  it('Wan: contém os nós de D5 e todas as ligações apontam para nós existentes', () => {
    const wf = montar_workflow_movimento({ modelo: 'wan', ...base, quadros: 121 })
    for (const c of ['UNETLoader', 'ModelSamplingSD3', 'CLIPLoader', 'VAELoader',
      'Wan22ImageToVideoLatent', 'KSampler', 'VAEDecode', 'SaveWEBM', 'LoadImage']) {
      expect(() => achar(wf, c), c).not.toThrow()
    }
    expect(achar(wf, 'CLIPLoader').inputs.type).toBe('wan')
    expect(achar(wf, 'Wan22ImageToVideoLatent').inputs).toMatchObject({ length: 121, width: 1280, height: 704 })
    expect(achar(wf, 'KSampler').inputs).toMatchObject({ steps: 30, cfg: 5, seed: 42 })
    ligacoes_validas(wf)
  })

  it('o texto positivo e o negativo chegam aos dois CLIPTextEncode', () => {
    for (const modelo of ['ltx', 'wan'] as const) {
      const textos = nos(montar_workflow_movimento({ modelo, ...base, quadros: 97 }))
        .filter(([, n]) => n.class_type === 'CLIPTextEncode').map(([, n]) => n.inputs.text)
      expect(textos).toEqual(expect.arrayContaining(['um gato', 'borrado']))
    }
  })
})

describe('resolucao_ltx', () => {
  it('aceita as três resoluções e cai em 960x544 no resto', () => {
    expect(resolucao_ltx('832x480')).toEqual({ largura: 832, altura: 480 })
    expect(resolucao_ltx('1216x704')).toEqual({ largura: 1216, altura: 704 })
    expect(resolucao_ltx(null)).toEqual({ largura: 960, altura: 544 })
    expect(resolucao_ltx('1x1')).toEqual({ largura: 960, altura: 544 })
  })
  it('o grafo LTX usa a largura/altura recebidas', () => {
    const wf = montar_workflow_movimento({ modelo: 'ltx', ...base, quadros: 97, largura: 1216, altura: 704 })
    expect(achar(wf, 'LTXVImgToVideo').inputs).toMatchObject({ width: 1216, height: 704 })
  })
})
