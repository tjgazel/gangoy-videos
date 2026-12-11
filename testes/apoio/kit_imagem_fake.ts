// kits-e-motores · 4.5 · Kit `imagem` falso (ids reais do kit, arquivos pequenos) para os testes de
// render: `garantir_kit_imagem` confere os 3 arquivos com o tamanho do catálogo injetado.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pasta_modelo, type ModeloCatalogo } from '../../backend/modelos/catalogo_modelos'

export const ARQUIVO_KLEIN = 'flux-2-klein-4b-fp8.safetensors'

export const CATALOGO_IMAGEM_FAKE: ModeloCatalogo[] = [
  { id: 'flux2_klein_4b_fp8', nome: 'FLUX.2 klein', tipo: 'diffusion_model', arquivo: ARQUIVO_KLEIN, url: 'http://127.0.0.1:1/z', tamanho_bytes: 8, sha256: 'x' },
  { id: 'qwen_3_4b', nome: 'Qwen 3 4B', tipo: 'text_encoder', arquivo: 'qwen_3_4b.safetensors', url: 'http://127.0.0.1:1/q', tamanho_bytes: 8, sha256: 'x' },
  { id: 'flux2_vae', nome: 'VAE', tipo: 'vae', arquivo: 'flux2-vae.safetensors', url: 'http://127.0.0.1:1/a', tamanho_bytes: 8, sha256: 'x' },
]

// Grava os arquivos do kit (todos, ou só os `ids` pedidos) com o tamanho do catálogo.
export function instalar_kit_imagem(
  raiz: string,
  catalogo: readonly ModeloCatalogo[] = CATALOGO_IMAGEM_FAKE,
  ids: string[] = ['flux2_klein_4b_fp8', 'qwen_3_4b', 'flux2_vae'],
): void {
  for (const m of catalogo.filter((x) => ids.includes(x.id))) {
    const pasta = pasta_modelo(m, raiz)
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, m.arquivo), Buffer.alloc(m.tamanho_bytes, 1))
  }
}
