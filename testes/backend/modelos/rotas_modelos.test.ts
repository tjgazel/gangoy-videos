// imagem-real-por-cena · 1.3 · Rotas de modelos: catálogo (contrato zod), 404, 200 e 202 com SSE.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { pasta_modelo, type ModeloCatalogo } from '../../../backend/modelos/catalogo_modelos'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { esquema_catalogo_modelos, esquema_modelo_progresso } from '../../../compartilhado/contratos/modelos'

const CONTEUDO = Buffer.alloc(50 * 1024, 3)
const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

let dir: string
let raiz: string
let fake: http.Server
let requisicoes: number
let modelo: ModeloCatalogo
let inst: InstanciaServidor
let base: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rotas-modelos-'))
  raiz = path.join(dir, 'raiz')
  requisicoes = 0
  fake = http.createServer((_req, res) => {
    requisicoes++
    res.writeHead(200, { 'content-length': CONTEUDO.length })
    res.end(CONTEUDO)
  })
  await new Promise<void>((r) => fake.listen(0, '127.0.0.1', r))
  const porta = (fake.address() as { port: number }).port
  modelo = {
    id: 'ckpt_fake',
    nome: 'Fake',
    tipo: 'checkpoint',
    arquivo: 'fake.safetensors',
    url: `http://127.0.0.1:${porta}/fake.safetensors`,
    tamanho_bytes: CONTEUDO.length,
    sha256: createHash('sha256').update(CONTEUDO).digest('hex'),
    descricao: 'Checkpoint de teste.',
    licenca: 'apache-2.0',
    gatilho: null,
  }
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sem_gpu,
    deps_modelos: { raiz, catalogo: [modelo], espaco_livre: async () => 1e12, intervalo_ms: 0 },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterEach(async () => {
  await inst.parar()
  fake.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

describe('rotas de modelos', () => {
  it('GET /api/modelos/catalogo valida no esquema zod', async () => {
    const res = await fetch(`${base}/api/modelos/catalogo`)
    expect(res.status).toBe(200)
    const corpo = esquema_catalogo_modelos.parse(await res.json())
    expect(corpo.modelos).toHaveLength(1)
    expect(corpo.modelos[0].estado).toBe('ausente')
    expect(corpo.modelos[0]).toMatchObject({ descricao: 'Checkpoint de teste.', licenca: 'apache-2.0', gatilho: null })
  })

  it('POST em id desconhecido devolve 404 com erro', async () => {
    const res = await fetch(`${base}/api/modelos/x/instalar`, { method: 'POST' })
    expect(res.status).toBe(404)
    expect(typeof ((await res.json()) as { erro: string }).erro).toBe('string')
  })

  it('modelo instalado devolve 200 sem baixar', async () => {
    const pasta = pasta_modelo(modelo, raiz)
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, modelo.arquivo), CONTEUDO)
    const res = await fetch(`${base}/api/modelos/${modelo.id}/instalar`, { method: 'POST' })
    expect(res.status).toBe(200)
    expect(requisicoes).toBe(0)
  })

  it('modelo ausente devolve 202 e o SSE chega a concluido', async () => {
    const eventos: Array<Record<string, unknown>> = []
    const concluido = new Promise<void>((resolve) => {
      const cancelar = inst.barramento.assinar((tipo, dados) => {
        if (tipo !== 'modelo_progresso') return
        const ev = esquema_modelo_progresso.parse(dados)
        eventos.push(ev)
        if (ev.fase === 'concluido' || ev.fase === 'erro') { cancelar(); resolve() }
      })
    })
    const res = await fetch(`${base}/api/modelos/${modelo.id}/instalar`, { method: 'POST' })
    expect(res.status).toBe(202)
    expect(await res.json()).toEqual({ id: modelo.id, estado: 'baixando' })
    await concluido
    expect(eventos.at(-1)?.fase).toBe('concluido')
    const cat = esquema_catalogo_modelos.parse(await (await fetch(`${base}/api/modelos/catalogo`)).json())
    expect(cat.modelos[0].estado).toBe('instalado')
  })
})
