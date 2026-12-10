// movimento-real-comfyui · 4.6 · Rotas de vídeo no modo `movimento`: 422 por falta de pesos antes
// do 202, enfileiramento de `render_movimento` e encadeamento imagem → vídeo. ComfyUI fake.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { pasta_modelo, type ModeloCatalogo } from '../../../backend/modelos/catalogo_modelos'
import { CATALOGO_IMAGEM_FAKE, instalar_kit_imagem } from '../../apoio/kit_imagem_fake'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import type { ExecutarFfmpeg } from '../../../backend/nucleo/executar_ffmpeg'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { aguardar_jobs, type RespostaJobs } from '../../apoio/aguardar_jobs'
import { canal_padrao } from '../../apoio/canal_padrao'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

const TAMANHO = 64
function fake(id: string, tipo: ModeloCatalogo['tipo']): ModeloCatalogo {
  return { id, nome: id, tipo, arquivo: `${id}.safetensors`, url: 'http://127.0.0.1:1/x', tamanho_bytes: TAMANHO, sha256: 'x' }
}
// Catálogo fake com os ids do kit `video_ia` (KITS em kits.ts) e tamanhos mínimos.
const IDS_VIDEO_IA = [
  'wan22_i2v_high_noise_14b_fp8', 'wan22_i2v_low_noise_14b_fp8', 'wan22_lightx2v_4steps_high_noise',
  'wan22_lightx2v_4steps_low_noise', 'wan21_vae', 'umt5_xxl_fp8',
]
const catalogo: ModeloCatalogo[] = [
  ...IDS_VIDEO_IA.map((id) => fake(id, 'diffusion_model')),
  ...CATALOGO_IMAGEM_FAKE, // kits-e-motores · 4.5 · kit `imagem` falso
]

function criar_comfyui_fake(): Promise<{ server: Server; url: string }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/prompt') {
        req.resume()
        req.on('end', () => {
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ prompt_id: 'p-1' }))
        })
        return
      }
      if (req.url?.startsWith('/history/')) {
        const id = req.url.slice('/history/'.length)
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ [id]: { status: { completed: true, status_str: 'success' }, outputs: { '9': { images: [{ filename: 'c.png', subfolder: '', type: 'output' }] } } } }))
        return
      }
      if (req.url?.startsWith('/view?')) {
        res.writeHead(200, { 'Content-Type': 'image/png' })
        res.end(Buffer.from('PNG'))
        return
      }
      res.writeHead(404).end() // /object_info: o job de movimento falha cedo; o teste só olha o enfileiramento
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }))
  })
}

const ffmpeg_fake: ExecutarFfmpeg = async (args) => { writeFileSync(args[args.length - 1], 'mp4-falso') }

let dir: string
let workspace: string
let raiz: string
let inst: InstanciaServidor
let comfy: { server: Server; url: string }
let base: string

function instalar(...ids: string[]): void {
  for (const id of ids) {
    const m = catalogo.find((x) => x.id === id)!
    mkdirSync(pasta_modelo(m, raiz), { recursive: true })
    writeFileSync(path.join(pasta_modelo(m, raiz), m.arquivo), Buffer.alloc(TAMANHO, 1))
  }
}

async function subir(): Promise<void> {
  comfy = await criar_comfyui_fake()
  raiz = path.join(dir, 'raiz')
  instalar_kit_imagem(raiz)
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sem_gpu,
    url_comfyui: comfy.url,
    deps_modelos: { raiz, catalogo },
    deps_video: { ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: ffmpeg_fake },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/workspace`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caminho: workspace }),
  })
  expect(res.status).toBe(200)
}

async function criar_projeto(extra: Record<string, unknown> = {}): Promise<{ id: string; alias: string }> {
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: 'Projeto Movimento', modelo: 'm', num_cenas: 2, modo_video: 'movimento', ...extra, canal_id: await canal_padrao(base) }),
  })
  expect(res.status).toBe(201)
  return ((await res.json()) as { projeto: { id: string; alias: string } }).projeto
}

function gravar_imagem(alias: string, ordem: number): void {
  const pasta = pasta_cena(workspace, alias, ordem)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, 'imagem.png'), 'x')
}

const post = (url: string): Promise<Response> =>
  fetch(`${base}${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rmv-'))
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
})

afterEach(async () => {
  await inst?.parar()
  comfy?.server.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('kits-e-motores 2.4 — kit video_ia e enfileiramento', () => {
  it('Pesos ausentes: 422 citando o tamanho que falta e o kit Vídeo por IA, nas duas rotas, sem job', async () => {
    await subir()
    const p = await criar_projeto({ modelo_movimento: 'wan' })
    gravar_imagem(p.alias, 1)
    for (const url of [`/api/render/${p.id}/videos-pendentes`, `/api/render/${p.id}/cena/1/video`]) {
      const res = await post(url)
      expect(res.status).toBe(422)
      const corpo = (await res.json()) as { erro: string; sugestao?: string }
      // 6 arquivos fake de 64 bytes, nenhum instalado.
      expect(corpo.erro).toBe('O kit Vídeo por IA não está instalado: faltam 384 bytes.')
      expect(corpo.sugestao).toContain('tela Modelos')
    }
    expect(listar_jobs(inst.banco)).toEqual([])
  })

  it('kit video_ia instalado: 202 e job render_movimento', async () => {
    await subir()
    instalar(...IDS_VIDEO_IA)
    const p = await criar_projeto({ modelo_movimento: 'wan' })
    gravar_imagem(p.alias, 1)
    const res = await post(`/api/render/${p.id}/cena/1/video`)
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`video:${p.id}:cena_1`])
    await aguardar_jobs(inst, corpo.jobs)
    expect(listar_jobs(inst.banco).map((j) => j.nome)).toEqual(['render_movimento'])
    const pendentes = await post(`/api/render/${p.id}/videos-pendentes`)
    expect(pendentes.status).toBe(202)
    await aguardar_jobs(inst, ((await pendentes.json()) as RespostaJobs).jobs)
  })
})

describe('movimento-real-comfyui 4.6 — encadeamento', () => {
  it('imagem concluída em projeto movimento encadeia render_movimento', async () => {
    await subir()
    const p = await criar_projeto({ modelo_movimento: 'wan' })
    const corpo = (await (await post(`/api/render/${p.id}`)).json()) as RespostaJobs
    await aguardar_jobs(inst, corpo.jobs)
    const videos = listar_jobs(inst.banco).filter((j) => j.referencia?.startsWith('video:'))
    expect(videos.map((j) => j.nome)).toEqual(['render_movimento', 'render_movimento'])
    expect(videos.map((j) => j.referencia).sort()).toEqual([`video:${p.id}:cena_1`, `video:${p.id}:cena_2`])
    for (const j of videos) await inst.executor.aguardar(j.id)
  })
})
