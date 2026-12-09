// movimento-real-comfyui · 2.1 (D11) · Tipos do catálogo, pasta por tipo e os 5 arquivos de movimento.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import {
  CATALOGO,
  arquivos_checkpoint,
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
  })

  it('instala um text_encoder em models/text_encoders', async () => {
    const m = item('text_encoder')
    const final = await instalar_modelo(m.id, { raiz, catalogo: [m], espaco_livre: async () => 1e12, intervalo_ms: 0 })
    expect(final.fase).toBe('concluido')
    expect(existsSync(path.join(raiz, 'ferramentas', 'comfyui', 'models', 'text_encoders', m.arquivo))).toBe(true)
  })

  it('arquivos_checkpoint ignora o checkpoint do pacote ltx', () => {
    const imagem = item('checkpoint', { id: 'img', arquivo: 'imagem.safetensors' })
    const ltx = item('checkpoint', { id: 'ltx', arquivo: 'ltx.safetensors', pacote: 'ltx' })
    expect(arquivos_checkpoint({ catalogo: [imagem, ltx] })).toEqual(['imagem.safetensors'])
  })

  it('instala uma LoRA em models/loras', async () => {
    const m = item('lora', { gatilho: 'x' })
    const final = await instalar_modelo(m.id, { raiz, catalogo: [m], espaco_livre: async () => 1e12, intervalo_ms: 0 })
    expect(final.fase).toBe('concluido')
    expect(existsSync(path.join(raiz, 'ferramentas', 'comfyui', 'models', 'loras', m.arquivo))).toBe(true)
  })

  it('arquivos_checkpoint ignora LoRAs', () => {
    const imagem = item('checkpoint', { id: 'img', arquivo: 'imagem.safetensors' })
    const lora = item('lora', { id: 'lr', arquivo: 'lora.safetensors', gatilho: 'x' })
    expect(arquivos_checkpoint({ catalogo: [imagem, lora] })).toEqual(['imagem.safetensors'])
  })

  it('traz os 5 arquivos de movimento do D11', () => {
    const por_id = (p: string) => CATALOGO.filter((m) => m.pacote === p).map((m) => m.arquivo).sort()
    expect(por_id('ltx')).toEqual(['ltxv-2b-0.9.6-distilled-04-25.safetensors', 't5xxl_fp8_e4m3fn_scaled.safetensors'])
    expect(por_id('wan')).toEqual([
      'umt5_xxl_fp8_e4m3fn_scaled.safetensors',
      'wan2.2_ti2v_5B_fp16.safetensors',
      'wan2.2_vae.safetensors',
    ])
    const total = (p: string) => CATALOGO.filter((m) => m.pacote === p).reduce((s, m) => s + m.tamanho_bytes, 0)
    expect(total('ltx')).toBe(6340744028 + 5157348688)
    expect(total('wan')).toBe(9999658848 + 1409400960 + 6735906897)
    expect(CATALOGO.find((m) => m.arquivo === 'wan2.2_vae.safetensors')?.sha256).toBe('e40321bd36b9709991dae2530eb4ac303dd168276980d3e9bc4b6e2b75fed156')
  })
})
