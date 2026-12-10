// kits-e-motores · 1.2 (D1/D3) · Kits do catálogo e estado de cada kit.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { CATALOGO, pasta_modelo, type ModeloCatalogo } from '../../../backend/modelos/catalogo_modelos'
import { KITS, estado_kits, formatar_bytes, garantir_kit, obter_kit, pasta_no, type Kit } from '../../../backend/modelos/kits'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { esquema_lista_kits } from '../../../compartilhado/contratos/modelos'

// Mesmos ids do catálogo real, com tamanhos pequenos para caber na pasta temporária.
const CATALOGO_PEQUENO: ModeloCatalogo[] = CATALOGO.map((m, i) => ({ ...m, tamanho_bytes: 10 + i }))

let raiz: string
beforeEach(async () => {
  raiz = await mkdtemp(path.join(os.tmpdir(), 'kits-'))
})
afterEach(async () => {
  await rm(raiz, { recursive: true, force: true })
})

async function criar(id: string, catalogo: readonly ModeloCatalogo[] = CATALOGO_PEQUENO): Promise<void> {
  const m = catalogo.find((x) => x.id === id)!
  const pasta = pasta_modelo(m, raiz)
  await mkdir(pasta, { recursive: true })
  await writeFile(path.join(pasta, m.arquivo), Buffer.alloc(m.tamanho_bytes))
}

function tamanho(id: string): number {
  return CATALOGO_PEQUENO.find((m) => m.id === id)!.tamanho_bytes
}

describe('kits do catálogo', () => {
  it('Composição dos kits: 4 kits, video_ia com 6 arquivos e base com o nó MMAudio', () => {
    expect(KITS.map((k) => k.id)).toEqual(['imagem', 'video_ia', 'base', 'upscale'])
    expect(obter_kit('video_ia').modelos).toHaveLength(6)
    expect(obter_kit('imagem').modelos).toEqual(['z_image_turbo_bf16', 'qwen_3_4b', 'z_image_ae'])
    expect(obter_kit('base').nos.map((n) => n.nome)).toEqual(['ComfyUI-MMAudio'])
    expect(obter_kit('base').nos[0]).toMatchObject({
      repo: 'https://github.com/kijai/ComfyUI-MMAudio',
      commit: '8eaeb72',
      pasta: 'ComfyUI-MMAudio',
    })
    const ids = new Set(CATALOGO.map((m) => m.id))
    for (const k of KITS) for (const id of k.modelos) expect(ids.has(id)).toBe(true)
    expect(() => obter_kit('nao_existe')).toThrow()
  })

  it('nada instalado: todos ausentes e o resultado passa no esquema', async () => {
    const kits = await estado_kits({ raiz, catalogo: CATALOGO_PEQUENO })
    expect(kits.every((k) => k.estado === 'ausente')).toBe(true)
    expect(esquema_lista_kits.parse({ kits })).toBeTruthy()
    const imagem = kits.find((k) => k.id === 'imagem')!
    expect(imagem.visuais).toEqual(['desenho_2d', 'animacao_3d', 'realista', 'livro_ilustrado'])
    expect(kits.find((k) => k.id === 'video_ia')!.visuais).toEqual(['animacao_3d', 'realista'])
    expect(kits.find((k) => k.id === 'upscale')!.visuais).toEqual([])
  })

  it('Kit parcial: só o Z-Image presente → imagem parcial, faltam codificador + VAE', async () => {
    await criar('z_image_turbo_bf16')
    const kits = await estado_kits({ raiz, catalogo: CATALOGO_PEQUENO })
    const imagem = kits.find((k) => k.id === 'imagem')!
    expect(imagem.estado).toBe('parcial')
    expect(imagem.faltam_bytes).toBe(tamanho('qwen_3_4b') + tamanho('z_image_ae'))
    expect(imagem.tamanho_total).toBe(tamanho('z_image_turbo_bf16') + tamanho('qwen_3_4b') + tamanho('z_image_ae'))
    expect(imagem.arquivos.find((a) => a.id === 'z_image_turbo_bf16')!.estado).toBe('instalado')
    expect(esquema_lista_kits.parse({ kits })).toBeTruthy()
  })

  it('Arquivo compartilhado: instalado nos dois kits e fora do faltam_bytes', async () => {
    const kits_teste: Kit[] = [
      { id: 'k1', nome: 'K1', descricao: 'Um.', modelos: ['z_image_ae', 'qwen_3_4b'], nos: [] },
      { id: 'k2', nome: 'K2', descricao: 'Dois.', modelos: ['z_image_ae', 'wan21_vae'], nos: [] },
    ]
    await criar('z_image_ae')
    const kits = await estado_kits({ raiz, catalogo: CATALOGO_PEQUENO, kits: kits_teste })
    const [k1, k2] = kits
    expect(k1.arquivos.find((a) => a.id === 'z_image_ae')!.estado).toBe('instalado')
    expect(k2.arquivos.find((a) => a.id === 'z_image_ae')!.estado).toBe('instalado')
    expect(k1.faltam_bytes).toBe(tamanho('qwen_3_4b'))
    expect(k2.faltam_bytes).toBe(tamanho('wan21_vae'))
    expect(k1.estado).toBe('parcial')
  })

  it('Kit com nó ausente: arquivos do base presentes, sem a pasta do nó → parcial', async () => {
    for (const id of obter_kit('base').modelos) await criar(id)
    let base = (await estado_kits({ raiz, catalogo: CATALOGO_PEQUENO })).find((k) => k.id === 'base')!
    expect(base.estado).toBe('parcial')
    expect(base.faltam_bytes).toBe(0)
    expect(base.nos).toEqual([{ nome: 'ComfyUI-MMAudio', estado: 'ausente' }])

    await mkdir(pasta_no(obter_kit('base').nos[0], raiz), { recursive: true })
    base = (await estado_kits({ raiz, catalogo: CATALOGO_PEQUENO })).find((k) => k.id === 'base')!
    expect(base.estado).toBe('instalado')
    expect(base.nos[0].estado).toBe('instalado')
  })
})

describe('kits-e-motores 2.4 — garantir_kit', () => {
  it('Pesos ausentes: 422 citando o tamanho que falta (GB com vírgula) e a tela Modelos', async () => {
    const erro = await garantir_kit('video_ia', { raiz }).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroOperacional)
    const e = erro as ErroOperacional
    expect(e.status).toBe(422)
    expect(e.message).toBe('O kit Vídeo por IA não está instalado: faltam 35,4 GB.')
    expect(e.sugestao).toContain('Instale o kit Vídeo por IA pela tela Modelos')
  })

  it('kit completo: não lança', async () => {
    for (const id of obter_kit('video_ia').modelos) await criar(id)
    await expect(garantir_kit('video_ia', { raiz, catalogo: CATALOGO_PEQUENO })).resolves.toBeUndefined()
  })

  it('formatar_bytes: GB, MB e bytes com vírgula decimal', () => {
    expect(formatar_bytes(1.5 * 1024 ** 3)).toBe('1,5 GB')
    expect(formatar_bytes(2.5 * 1024 ** 2)).toBe('2,5 MB')
    expect(formatar_bytes(384)).toBe('384 bytes')
  })
})
