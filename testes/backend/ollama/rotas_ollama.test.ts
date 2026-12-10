// modelo-padrao · 1.3 · GET /api/ollama/modelos e PUT /api/ollama/modelo, com Ollama fake em porta efêmera:
//  - só modelos com visão, em ordem alfabética, com `cabe_na_vram`, `sugerido` e `escolhido` (nulo em banco novo)
//  - Ollama sem modelos → 200 com lista vazia; porta fechada → 503 com `erro` e `sugestao`
//  - PUT grava o modelo com visão instalado; 422 sem visão ou não instalado, sem mudar o gravado
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'

const GB = 1024 ** 3

interface ModeloFake { name: string; size?: number; vision?: boolean }

function criar_ollama_fake(modelos: ModeloFake[]): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.setHeader('Content-Type', 'application/json')
      if (req.url === '/api/tags') {
        return void res.end(JSON.stringify({ models: modelos.map(({ name, size }) => ({ name, size })) }))
      }
      if (req.url === '/api/version') return void res.end(JSON.stringify({ version: '0.6.0' }))
      if (req.url === '/api/show') {
        let corpo = ''
        req.on('data', (c) => (corpo += c))
        req.on('end', () => {
          const m = modelos.find((x) => x.name === (JSON.parse(corpo) as { model: string }).model)
          if (!m) { res.statusCode = 404; return void res.end('{}') }
          res.end(JSON.stringify({ capabilities: m.vision === false ? ['completion'] : ['completion', 'vision'] }))
        })
        return
      }
      res.statusCode = 404
      res.end('{}')
    })
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })
    })
  })
}

function fonte_com_gpus(vram_gb: number[]): FonteRecursos {
  return {
    listar_gpus: () => vram_gb.map((v, i) => ({ nome: `GPU ${i}`, vram_total_gb: v, vram_livre_gb: v })),
    informar_cpu: () => ({ nome: 'cpu', nucleos: 4 }),
    informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
    informar_driver: () => null,
  }
}

const instancias: InstanciaServidor[] = []
const servidores: Server[] = []
const dirs: string[] = []

async function subir(url_ollama: string, gpus: number[] = [16]): Promise<string> {
  const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rotas-ollama-'))
  dirs.push(dir)
  const inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'), porta: 0, url_ollama, fonte_recursos: fonte_com_gpus(gpus),
  })
  await inst.iniciar()
  instancias.push(inst)
  return `http://127.0.0.1:${inst.porta}`
}

const modelos_fake: ModeloFake[] = [
  { name: 'zeta', size: 6 * GB },
  { name: 'alfa', size: 20 * GB },
  { name: 'meio', size: 9 * GB },
  { name: 'so-texto', size: 2 * GB, vision: false },
]

let base_com_modelos: string
let base_sem_placa: string
let base_vazio: string
let base_desligado: string
let base_put: string

beforeAll(async () => {
  const com = await criar_ollama_fake(modelos_fake)
  const vazio = await criar_ollama_fake([])
  servidores.push(com.server, vazio.server)
  base_com_modelos = await subir(com.url)
  base_sem_placa = await subir(com.url, [])
  base_vazio = await subir(vazio.url)
  base_desligado = await subir('http://127.0.0.1:1')
  base_put = await subir(com.url)
})

afterAll(async () => {
  for (const i of instancias) await i.parar()
  for (const s of servidores) s.close()
  for (const d of dirs) rmSync(d, { recursive: true, force: true })
})

describe('GET /api/ollama/modelos', () => {
  it('só modelos com visão, ordenados por nome, com aviso de VRAM e sugestão; escolhido nulo em banco novo', async () => {
    const res = await fetch(`${base_com_modelos}/api/ollama/modelos`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      modelos: [
        { nome: 'alfa', tamanho_bytes: 20 * GB, cabe_na_vram: false },
        { nome: 'meio', tamanho_bytes: 9 * GB, cabe_na_vram: true },
        { nome: 'zeta', tamanho_bytes: 6 * GB, cabe_na_vram: true },
      ],
      escolhido: null,
      escolhido_instalado: false,
      sugerido: 'zeta',
      vram_total_gb: 16,
    })
  })

  it('sem placa detectada: cabe_na_vram nulo e sugerido é o menor', async () => {
    const corpo = (await (await fetch(`${base_sem_placa}/api/ollama/modelos`)).json()) as {
      modelos: Array<{ cabe_na_vram: boolean | null }>
      sugerido: string
      vram_total_gb: number | null
    }
    expect(corpo.modelos.every((m) => m.cabe_na_vram === null)).toBe(true)
    expect(corpo.sugerido).toBe('zeta')
    expect(corpo.vram_total_gb).toBeNull()
  })

  it('Ollama ligado sem modelos → 200 com lista vazia', async () => {
    const res = await fetch(`${base_vazio}/api/ollama/modelos`)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ modelos: [], sugerido: null, escolhido: null })
  })

  it('Ollama desligado → 503 com erro e sugestao', async () => {
    const res = await fetch(`${base_desligado}/api/ollama/modelos`)
    expect(res.status).toBe(503)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toBe('O Ollama não está respondendo.')
    expect(corpo.sugestao).toContain('Ligue o Ollama')
  })
})

describe('PUT /api/ollama/modelo', () => {
  const put = (modelo: unknown): Promise<Response> =>
    fetch(`${base_put}/api/ollama/modelo`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modelo }),
    })

  it('modelo sem visão → 422 e nada gravado; não instalado → 422', async () => {
    const sem_visao = await put('so-texto')
    expect(sem_visao.status).toBe(422)
    const corpo = (await sem_visao.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toBeTruthy()
    expect(corpo.sugestao).toBeTruthy()
    expect((await put('nao-existe')).status).toBe(422)
    const lido = (await (await fetch(`${base_put}/api/ollama/modelos`)).json()) as { escolhido: string | null }
    expect(lido.escolhido).toBeNull()
  })

  it('grava o modelo com visão e a leitura seguinte devolve o mesmo valor', async () => {
    const res = await put('meio')
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ escolhido: 'meio', escolhido_instalado: true, sugerido: 'zeta' })
    const lido = (await (await fetch(`${base_put}/api/ollama/modelos`)).json()) as { escolhido: string }
    expect(lido.escolhido).toBe('meio')
    // 422 posterior não muda o valor gravado
    expect((await put('so-texto')).status).toBe(422)
    const depois = (await (await fetch(`${base_put}/api/ollama/modelos`)).json()) as { escolhido: string }
    expect(depois.escolhido).toBe('meio')
  })
})
