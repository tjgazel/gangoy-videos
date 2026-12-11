// movimento-real-comfyui · 2.1 (D11) · Tipos do catálogo e pasta por tipo.
// kits-e-motores · 1.1 (D2) · Arquivos dos 4 kits e tipo `mmaudio`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import {
  CATALOGO,
  instalar_modelo,
  pasta_modelo,
  type ModeloCatalogo,
} from '../../../backend/modelos/catalogo_modelos'

const CONTEUDO = Buffer.alloc(20 * 1024, 5)
let servidor: http.Server
let porta: number
let raiz: string

function item(tipo: ModeloCatalogo['tipo'], extra: Partial<ModeloCatalogo> = {}): ModeloCatalogo {
  return {
    id: `item_${tipo}`,
    nome: tipo,
    tipo,
    arquivo: `${tipo}.safetensors`,
    url: `http://127.0.0.1:${porta}/${tipo}.safetensors`,
    tamanho_bytes: CONTEUDO.length,
    sha256: createHash('sha256').update(CONTEUDO).digest('hex'),
    descricao: 'Teste.',
    licenca: 'desconhecida',
    gatilho: null,
    ...extra,
  }
}

beforeEach(async () => {
  raiz = await mkdtemp(path.join(os.tmpdir(), 'catalogo-tipos-'))
  servidor = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-length': CONTEUDO.length })
    res.end(CONTEUDO)
  })
  await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r))
  porta = (servidor.address() as { port: number }).port
})
afterEach(async () => {
  servidor.close()
  await rm(raiz, { recursive: true, force: true })
})

describe('catálogo com tipos', () => {
  it('pasta_modelo usa a pasta do tipo', () => {
    const base = path.join(raiz, 'ferramentas', 'comfyui', 'models')
    expect(pasta_modelo(item('checkpoint'), raiz)).toBe(path.join(base, 'checkpoints'))
    expect(pasta_modelo(item('diffusion_model'), raiz)).toBe(path.join(base, 'diffusion_models'))
    expect(pasta_modelo(item('text_encoder'), raiz)).toBe(path.join(base, 'text_encoders'))
    expect(pasta_modelo(item('vae'), raiz)).toBe(path.join(base, 'vae'))
    expect(pasta_modelo(item('lora', { gatilho: 'x' }), raiz)).toBe(path.join(base, 'loras'))
    expect(pasta_modelo(item('mmaudio'), raiz)).toBe(path.join(base, 'mmaudio'))
  })

  it('instala um text_encoder em models/text_encoders', async () => {
    const m = item('text_encoder')
    const final = await instalar_modelo(m.id, { raiz, catalogo: [m], espaco_livre: async () => 1e12, intervalo_ms: 0 })
    expect(final.fase).toBe('concluido')
    expect(existsSync(path.join(raiz, 'ferramentas', 'comfyui', 'models', 'text_encoders', m.arquivo))).toBe(true)
  })

  it('instala uma LoRA em models/loras', async () => {
    const m = item('lora', { gatilho: 'x' })
    const final = await instalar_modelo(m.id, { raiz, catalogo: [m], espaco_livre: async () => 1e12, intervalo_ms: 0 })
    expect(final.fase).toBe('concluido')
    expect(existsSync(path.join(raiz, 'ferramentas', 'comfyui', 'models', 'loras', m.arquivo))).toBe(true)
  })

  it('traz só os arquivos dos 4 kits, cada um na pasta certa', () => {
    const base = path.join(raiz, 'ferramentas', 'comfyui', 'models')
    const esperado = [
      // kit imagem
      'diffusion_models/flux-2-klein-4b-fp8.safetensors',
      'text_encoders/qwen_3_4b.safetensors',
      'vae/flux2-vae.safetensors',
      // kit video_ia
      'diffusion_models/wan2.2_i2v_high_noise_14B_fp8_scaled.safetensors',
      'diffusion_models/wan2.2_i2v_low_noise_14B_fp8_scaled.safetensors',
      'loras/wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors',
      'loras/wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors',
      'vae/wan_2.1_vae.safetensors',
      'text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors',
      // kit base
      'checkpoints/ace_step_1.5_turbo_aio.safetensors',
      'mmaudio/apple_DFN5B-CLIP-ViT-H-14-384_fp16.safetensors',
      'mmaudio/mmaudio_large_44k_v2_fp16.safetensors',
      'mmaudio/mmaudio_synchformer_fp16.safetensors',
      'mmaudio/mmaudio_vae_44k_fp16.safetensors',
      // kit upscale
      'diffusion_models/seedvr2_3b_int8_convrot.safetensors',
      'vae/seedvr2_ema_vae_fp16.safetensors',
    ]
    const obtido = CATALOGO.map((m) => path.relative(base, path.join(pasta_modelo(m, raiz), m.arquivo)).replace(/\\/g, '/'))
    expect(obtido.sort()).toEqual([...esperado].sort())
    expect(CATALOGO.filter((m) => m.tipo === 'mmaudio')).toHaveLength(4)
  })

  it('ids estáveis em snake_case, um por arquivo', () => {
    const ids = CATALOGO.map((m) => m.id)
    expect(new Set(ids).size).toBe(CATALOGO.length)
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(_[a-z0-9]+)*$/)
    expect(new Set(CATALOGO.map((m) => m.arquivo)).size).toBe(CATALOGO.length)
  })

  it('tamanho e sha256 do Hugging Face em todo item', () => {
    for (const m of CATALOGO) {
      expect(m.url).toMatch(/^https:\/\/huggingface\.co\/.+\/resolve\/main\/.+/)
      expect(m.url.endsWith(`/${m.arquivo}`)).toBe(true)
      expect(m.sha256).toMatch(/^[0-9a-f]{64}$/)
      expect(m.tamanho_bytes).toBeGreaterThan(0)
    }
    expect(CATALOGO.find((m) => m.arquivo === 'wan_2.1_vae.safetensors')?.tamanho_bytes).toBe(253815318)
  })

  it('não traz SDXL, LTX, T5, Wan 5B nem wan2.2_vae', () => {
    const proibido = /sd_xl|sdxl|realvis|juggernaut|animagine|[-_]xl[._]|ltx|t5xxl|ti2v_5b|^wan2\.2_vae/i
    for (const m of CATALOGO) expect(m.arquivo).not.toMatch(proibido)
  })
})
