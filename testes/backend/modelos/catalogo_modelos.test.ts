// imagem-real-por-cena · 1.1 · Catálogo de modelos e detecção de instalados.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  CATALOGO,
  estado_modelo,
  pasta_modelo,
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
  // referencias-visuais · 1.2 (D2): o FLUX.2 klein 4B fp8 é o motor de imagem e o motor antigo sai do catálogo.
  it('traz o klein 4B fp8 e o VAE flux2, sem o motor antigo nem SDXL', () => {
    const k = CATALOGO.find((m) => m.id === 'flux2_klein_4b_fp8')
    expect(k).toMatchObject({ tipo: 'diffusion_model', arquivo: 'flux-2-klein-4b-fp8.safetensors', tamanho_bytes: 4070624520, licenca: 'apache-2.0' })
    expect(k?.sha256).toBe('97ed34fe0567e436200f2faee3939b88f2b5d99f8af2a4dc16532c4245c0ccb6')
    expect(k?.url).toContain('black-forest-labs/FLUX.2-klein-4b-fp8')
    const v = CATALOGO.find((m) => m.id === 'flux2_vae')
    expect(v).toMatchObject({ tipo: 'vae', arquivo: 'flux2-vae.safetensors', tamanho_bytes: 336211292, licenca: 'apache-2.0' })
    expect(v?.sha256).toBe('868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3')
    expect(v?.url).toContain('Comfy-Org/Flux-2-Klein-4B')
    expect(CATALOGO.find((m) => m.id === 'sdxl_base_1_0')).toBeUndefined()
    expect(CATALOGO.filter((m) => new RegExp('z[_-]?' + 'image', 'i').test(`${m.id} ${m.nome} ${m.arquivo} ${m.descricao ?? ''}`))).toEqual([])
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

describe('itens do catálogo (kits-e-motores · D2)', () => {
  it('todos com nome, descrição e licença', () => {
    for (const m of CATALOGO) {
      expect(m.nome.length).toBeGreaterThan(0)
      expect(m.descricao?.length ?? 0).toBeGreaterThan(0)
      expect(m.licenca?.length ?? 0).toBeGreaterThan(0)
    }
  })

  it('as LoRAs lightx2v vão para models/loras e não têm gatilho', () => {
    const loras = CATALOGO.filter((m) => m.tipo === 'lora')
    expect(loras.map((m) => m.arquivo).sort()).toEqual([
      'wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors',
      'wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors',
    ])
    for (const lora of loras) {
      expect(lora.gatilho ?? null).toBeNull()
      expect(pasta_modelo(lora, raiz)).toBe(path.join(raiz, 'ferramentas', 'comfyui', 'models', 'loras'))
    }
  })

  it('nenhum item tem gatilho de estilo', () => {
    for (const m of CATALOGO) expect(m.gatilho ?? null).toBeNull()
  })
})
