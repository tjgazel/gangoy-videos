// Visuais: catálogo de estilos de imagem/vídeo com o que falta instalar.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { CATALOGO, pasta_modelo, type ModeloCatalogo } from '../../../backend/modelos/catalogo_modelos'
import { VISUAIS, listar_visuais } from '../../../backend/modelos/visuais'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

const IDS = ['sdxl_base_1_0', 'realvisxl_v5', 'lora_cute_cartoon', 'lora_render_3d', 'lora_aquarela', 'ltx_distilled_0_9_6', 'ltx_t5xxl_fp8']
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
  catalogo = IDS.map((id, i) => {
    const real = CATALOGO.find((m) => m.id === id) as ModeloCatalogo
    return { ...real, tamanho_bytes: 100 * (i + 1) }
  })
})

afterEach(() => {
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

describe('visuais', () => {
  it('define os quatro visuais com os campos', () => {
    expect(VISUAIS.map((v) => v.id)).toEqual(['desenho_2d', 'animacao_3d', 'realista', 'livro_ilustrado'])
    const d = VISUAIS.find((v) => v.id === 'desenho_2d')
    expect(d).toMatchObject({ nome: 'Desenho animado 2D', checkpoint: 'sdxl_base_1_0', lora: 'lora_cute_cartoon', modo_video: 'ken_burns', modelo_movimento: null })
    expect(VISUAIS.find((v) => v.id === 'realista')).toMatchObject({ checkpoint: 'realvisxl_v5', lora: null, modo_video: 'movimento', modelo_movimento: 'ltx' })
    for (const v of VISUAIS) {
      expect(v.descricao.length).toBeGreaterThan(0)
      expect(CATALOGO.some((m) => m.id === v.checkpoint)).toBe(true)
      if (v.lora) expect(CATALOGO.some((m) => m.id === v.lora)).toBe(true)
    }
  })

  it('catálogo real tem a Cute Cartoon com gatilho e licença', () => {
    const m = CATALOGO.find((x) => x.id === 'lora_cute_cartoon')
    expect(m).toMatchObject({ tipo: 'lora', gatilho: 'CuteCartoonAF, Cute Cartoon', licenca: 'creativeml-openrail-m', tamanho_bytes: 170540036 })
  })

  it('Lista com o que falta', async () => {
    instalar('sdxl_base_1_0')
    instalar('lora_aquarela')
    const lista = await listar_visuais({ raiz, catalogo })
    const livro = lista.find((v) => v.id === 'livro_ilustrado')
    expect(livro?.faltando).toEqual([])
    expect(livro?.tamanho_faltando).toBe(0)
    const real = lista.find((v) => v.id === 'realista')
    const ids = real?.faltando.map((f) => f.id)
    expect(ids).toEqual(['realvisxl_v5', 'ltx_distilled_0_9_6', 'ltx_t5xxl_fp8'])
    const soma = catalogo.filter((m) => ids?.includes(m.id)).reduce((s, m) => s + m.tamanho_bytes, 0)
    expect(real?.tamanho_faltando).toBe(soma)
    expect(lista.find((v) => v.id === 'desenho_2d')?.faltando.map((f) => f.id)).toEqual(['lora_cute_cartoon'])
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
})
