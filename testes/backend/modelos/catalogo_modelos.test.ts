// imagem-real-por-cena · 1.1 · Catálogo de modelos e detecção de instalados.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  CATALOGO,
  arquivos_checkpoint,
  estado_modelo,
  gatilho_do_estilo,
  pasta_modelo,
  primeiro_checkpoint_instalado,
  type ModeloCatalogo,
} from '../../../backend/modelos/catalogo_modelos'

const MODELO: ModeloCatalogo = {
  id: 'ckpt_teste',
  nome: 'Checkpoint de teste',
  tipo: 'checkpoint',
  arquivo: 'teste.safetensors',
  url: 'http://127.0.0.1:1/teste.safetensors',
  tamanho_bytes: 10,
  sha256: 'x'.repeat(64),
  descricao: 'Teste.',
  licenca: 'desconhecida',
  gatilho: null,
}

let raiz: string
beforeEach(async () => {
  raiz = await mkdtemp(path.join(os.tmpdir(), 'catalogo-'))
  await mkdir(pasta_modelo(MODELO, raiz), { recursive: true })
})
afterEach(async () => {
  await rm(raiz, { recursive: true, force: true })
})

describe('catálogo de modelos', () => {
  it('traz o checkpoint SDXL do D1', () => {
    const sdxl = CATALOGO.find((m) => m.id === 'sdxl_base_1_0')
    expect(sdxl?.arquivo).toBe('sd_xl_base_1.0.safetensors')
    expect(sdxl?.tamanho_bytes).toBe(6938078334)
  })

  it('pasta_modelo aponta para models/checkpoints do ComfyUI', () => {
    expect(pasta_modelo(MODELO, raiz)).toBe(path.join(raiz, 'ferramentas', 'comfyui', 'models', 'checkpoints'))
  })

  it('ausente quando não há arquivo', async () => {
    expect(await estado_modelo(MODELO.id, { raiz, catalogo: [MODELO] })).toBe('ausente')
  })

  it('ausente com só o .part ou com tamanho diferente', async () => {
    const pasta = pasta_modelo(MODELO, raiz)
    await writeFile(path.join(pasta, 'teste.safetensors.part'), Buffer.alloc(10))
    expect(await estado_modelo(MODELO.id, { raiz, catalogo: [MODELO] })).toBe('ausente')
    await writeFile(path.join(pasta, 'teste.safetensors'), Buffer.alloc(7))
    expect(await estado_modelo(MODELO.id, { raiz, catalogo: [MODELO] })).toBe('ausente')
  })

  it('instalado com o tamanho do catálogo', async () => {
    await writeFile(path.join(pasta_modelo(MODELO, raiz), 'teste.safetensors'), Buffer.alloc(10))
    expect(await estado_modelo(MODELO.id, { raiz, catalogo: [MODELO] })).toBe('instalado')
  })

  it('id fora do catálogo lança erro', async () => {
    await expect(estado_modelo('nao_existe', { raiz, catalogo: [MODELO] })).rejects.toThrow(/nao_existe/)
  })
})

describe('LoRA de estilo no catálogo', () => {
  it('há checkpoints e LoRAs, todos com descrição e licença', () => {
    expect(CATALOGO.some((m) => m.tipo === 'checkpoint')).toBe(true)
    expect(CATALOGO.some((m) => m.tipo === 'lora')).toBe(true)
    for (const m of CATALOGO) {
      expect(m.descricao?.length ?? 0).toBeGreaterThan(0)
      expect(m.licenca?.length ?? 0).toBeGreaterThan(0)
    }
  })

  it('a LoRA de render 3D tem gatilho e vai para models/loras', () => {
    const lora = CATALOGO.find((m) => m.id === 'lora_render_3d')
    expect(lora?.tipo).toBe('lora')
    expect(lora?.gatilho).toBe('3d style, 3d render')
    expect(pasta_modelo(lora as ModeloCatalogo, raiz)).toBe(path.join(raiz, 'ferramentas', 'comfyui', 'models', 'loras'))
  })

  it('só LoRA tem gatilho', () => {
    for (const m of CATALOGO) expect(m.gatilho != null).toBe(m.tipo === 'lora')
  })

  it('a lista de checkpoints e o padrão não incluem LoRAs', () => {
    const arquivos = arquivos_checkpoint()
    expect(arquivos).toContain('RealVisXL_V5.0_fp16.safetensors')
    expect(arquivos).not.toContain('3d_render_style_xl.safetensors')
    expect(primeiro_checkpoint_instalado({ raiz })).toBeNull()
  })

  it('gatilho_do_estilo busca a LoRA pelo arquivo', () => {
    expect(gatilho_do_estilo('pixel-art-xl.safetensors')).toBe('pixel art')
    expect(gatilho_do_estilo('sd_xl_base_1.0.safetensors')).toBeNull()
    expect(gatilho_do_estilo('nao_existe.safetensors')).toBeNull()
    expect(gatilho_do_estilo(null)).toBeNull()
  })
})
