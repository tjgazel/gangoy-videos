// Visuais: catálogo de estilos de imagem/vídeo com o que falta instalar.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { CATALOGO, pasta_modelo, type ModeloCatalogo } from '../../../backend/modelos/catalogo_modelos'
import { VISUAIS, listar_visuais } from '../../../backend/modelos/visuais'
import { KITS } from '../../../backend/modelos/kits'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

let dir: string
let raiz: string
let catalogo: ModeloCatalogo[]

function instalar(id: string): void {
  const m = catalogo.find((x) => x.id === id) as ModeloCatalogo
  const pasta = pasta_modelo(m, raiz)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, m.arquivo), Buffer.alloc(m.tamanho_bytes, 1))
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-visuais-'))
  raiz = path.join(dir, 'raiz')
  // Mesmos ids do catálogo real, com tamanhos pequenos.
  catalogo = CATALOGO.map((real, i) => ({ ...real, tamanho_bytes: 100 * (i + 1) }))
})

afterEach(() => {
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

describe('visuais', () => {
  it('define os quatro visuais com os campos', () => {
    expect(VISUAIS.map((v) => v.id)).toEqual(['desenho_2d', 'animacao_3d', 'realista', 'livro_ilustrado'])
    expect(VISUAIS.find((v) => v.id === 'desenho_2d')).toMatchObject({ nome: 'Desenho animado 2D', kits: ['imagem'], modo_video: 'ken_burns', modelo_movimento: null })
    expect(VISUAIS.find((v) => v.id === 'realista')).toMatchObject({ kits: ['imagem', 'video_ia'], modo_video: 'movimento', modelo_movimento: 'wan' })
    expect(VISUAIS.find((v) => v.id === 'animacao_3d')).toMatchObject({ kits: ['imagem', 'video_ia'], modo_video: 'movimento', modelo_movimento: 'wan' })
    expect(VISUAIS.find((v) => v.id === 'livro_ilustrado')).toMatchObject({ kits: ['imagem'], modo_video: 'ken_burns', modelo_movimento: null })
    for (const v of VISUAIS) {
      expect(v.descricao.length).toBeGreaterThan(0)
      expect(v.estilo_prompt.length).toBeGreaterThan(0)
      expect(v).not.toHaveProperty('checkpoint')
      expect(v).not.toHaveProperty('lora')
      for (const k of v.kits) expect(KITS.some((x) => x.id === k)).toBe(true)
    }
  })

  it('Lista com o que falta', async () => {
    for (const id of KITS.find((k) => k.id === 'imagem')!.modelos) instalar(id)
    const lista = await listar_visuais({ raiz, catalogo })
    const livro = lista.find((v) => v.id === 'livro_ilustrado')
    expect(livro?.kits).toEqual(['imagem'])
    expect(livro?.kits_faltando).toEqual([])
    expect(livro?.tamanho_faltando).toBe(0)
    const real = lista.find((v) => v.id === 'realista')
    const ids_video = KITS.find((k) => k.id === 'video_ia')!.modelos
    const tamanho_video = catalogo.filter((m) => ids_video.includes(m.id)).reduce((s, m) => s + m.tamanho_bytes, 0)
    expect(real?.kits).toEqual(['imagem', 'video_ia'])
    expect(real?.kits_faltando).toEqual([{ id: 'video_ia', nome: 'Vídeo por IA', tamanho_bytes: tamanho_video }])
    expect(real?.tamanho_faltando).toBe(tamanho_video)
    expect(lista.find((v) => v.id === 'desenho_2d')?.kits_faltando).toEqual([])
  })

  it('Kit imagem faltando (só o qwen_3_4b no disco): todo visual lista o kit com os bytes que faltam', async () => {
    instalar('qwen_3_4b')
    const lista = await listar_visuais({ raiz, catalogo })
    const faltam = catalogo.filter((m) => ['flux2_klein_4b_fp8', 'flux2_vae'].includes(m.id)).reduce((s, m) => s + m.tamanho_bytes, 0)
    for (const v of lista) {
      const k = v.kits_faltando.find((x) => x.id === 'imagem')
      expect(k?.tamanho_bytes).toBe(faltam)
    }
  })

  it('GET /api/visuais responde 200 com os quatro', async () => {
    const inst: InstanciaServidor = criar_servidor({
      caminho_banco: path.join(dir, 'g.sqlite'),
      porta: 0,
      fonte_recursos: fonte_sem_gpu,
      deps_modelos: { raiz, catalogo },
    })
    await inst.iniciar()
    try {
      const res = await fetch(`http://127.0.0.1:${inst.porta}/api/visuais`)
      expect(res.status).toBe(200)
      const corpo = (await res.json()) as { visuais: Array<{ id: string }> }
      expect(corpo.visuais).toHaveLength(4)
    } finally {
      await inst.parar()
    }
  })

  it('as rotas do catálogo avulso saíram: GET /api/modelos/catalogo e POST /api/modelos/:id/instalar dão 404', async () => {
    const inst: InstanciaServidor = criar_servidor({
      caminho_banco: path.join(dir, 'g.sqlite'),
      porta: 0,
      fonte_recursos: fonte_sem_gpu,
      deps_modelos: { raiz, catalogo },
    })
    await inst.iniciar()
    try {
      const base = `http://127.0.0.1:${inst.porta}`
      expect((await fetch(`${base}/api/modelos/catalogo`)).status).toBe(404)
      expect((await fetch(`${base}/api/modelos/${catalogo[0].id}/instalar`, { method: 'POST' })).status).toBe(404)
    } finally {
      await inst.parar()
    }
  })
})
