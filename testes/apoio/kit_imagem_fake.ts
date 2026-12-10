// kits-e-motores · 4.5 · Kit `imagem` falso (ids reais do kit, arquivos pequenos) para os testes de
// render: `garantir_kit_imagem` confere os 3 arquivos com o tamanho do catálogo injetado.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pasta_modelo, type ModeloCatalogo } from '../../backend/modelos/catalogo_modelos'

export const ARQUIVO_Z_IMAGE = 'z_image_turbo_bf16.safetensors'

export const CATALOGO_IMAGEM_FAKE: ModeloCatalogo[] = [
  { id: 'z_image_turbo_bf16', nome: 'Z-Image', tipo: 'diffusion_model', arquivo: ARQUIVO_Z_IMAGE, url: 'http://127.0.0.1:1/z', tamanho_bytes: 8, sha256: 'x' },
  { id: 'qwen_3_4b', nome: 'Qwen 3 4B', tipo: 'text_encoder', arquivo: 'qwen_3_4b.safetensors', url: 'http://127.0.0.1:1/q', tamanho_bytes: 8, sha256: 'x' },
  { id: 'z_image_ae', nome: 'VAE', tipo: 'vae', arquivo: 'ae.safetensors', url: 'http://127.0.0.1:1/a', tamanho_bytes: 8, sha256: 'x' },
]

// Grava os arquivos do kit (todos, ou só os `ids` pedidos) com o tamanho do catálogo.
export function instalar_kit_imagem(
  raiz: string,
  catalogo: readonly ModeloCatalogo[] = CATALOGO_IMAGEM_FAKE,
  ids: string[] = ['z_image_turbo_bf16', 'qwen_3_4b', 'z_image_ae'],
): void {
  for (const m of catalogo.filter((x) => ids.includes(x.id))) {
    const pasta = pasta_modelo(m, raiz)
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, m.arquivo), Buffer.alloc(m.tamanho_bytes, 1))
  }
}
