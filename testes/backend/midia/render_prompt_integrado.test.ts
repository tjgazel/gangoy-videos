// imagem-real-por-cena · 4.3 · Render integrado: prompt da cena, FLUX.2 klein do catálogo e
// negativo chegam ao grafo enviado ao ComfyUI; kit `imagem` ausente → 422 sem /prompt;
// a resposta do render lista só os jobs de imagem (o vídeo é encadeado).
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
import { workflow_em_portugues } from '../../../backend/comfyui/servico_comfyui'
import { seed_de_hex } from '../../../backend/midia/prompt_cena'
import { aguardar_jobs, type RespostaJobs } from '../../apoio/aguardar_jobs'
import { validar_grafo_comfyui } from '../../apoio/validar_grafo_comfyui'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { canal_padrao } from '../../apoio/canal_padrao'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

const TAMANHO = 64
// kits-e-motores · 4.5 · `modelo` = FLUX.2 klein do kit `imagem` falso (os 3 arquivos são instalados).
const modelo: ModeloCatalogo = CATALOGO_IMAGEM_FAKE[0]

interface ComfyFake {
  server: Server
  url: string
  prompts: Array<Record<string, any>>
}

function criar_comfyui_fake(): Promise<ComfyFake> {
  const prompts: Array<Record<string, any>> = []
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/prompt') {
        let corpo = ''
        req.on('data', (c) => (corpo += c))
        req.on('end', () => {
          prompts.push(JSON.parse(corpo).prompt)
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ prompt_id: `p-${prompts.length}` }))
        })
        return
      }
      if (req.url?.startsWith('/history/')) {
        const id = req.url.slice('/history/'.length)
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify({
            [id]: {
              status: { completed: true, status_str: 'success' },
              outputs: { '9': { images: [{ filename: 'cena.png', subfolder: '', type: 'output' }] } },
            },
          }),
        )
        return
      }
      if (req.url?.startsWith('/view?')) {
        res.writeHead(200, { 'Content-Type': 'image/png' })
        res.end(Buffer.from('PNG'))
        return
      }
      res.writeHead(404).end()
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({ server, url: `http://127.0.0.1:${port}`, prompts })
    })
  })
}

let dir: string
let raiz: string
let workspace: string
let inst: InstanciaServidor
let comfy: ComfyFake
let base: string

function instalar_checkpoint(): void {
  instalar_kit_imagem(raiz)
}

async function subir(): Promise<void> {
  comfy = await criar_comfyui_fake()
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sem_gpu,
    url_comfyui: comfy.url,
    deps_modelos: { raiz, catalogo: CATALOGO_IMAGEM_FAKE },
    // video-ken-burns: o vídeo encadeado usa um ffmpeg fake (escreve o arquivo de saída).
    deps_video: {
      ffmpeg_binario: () => 'ffmpeg-falso',
      executar_ffmpeg: async (args) => { writeFileSync(args[args.length - 1], 'mp4-falso') },
    },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/workspace`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caminho: workspace }),
  })
  expect(res.status).toBe(200)
}

async function criar_projeto_com_ana(): Promise<{ id: string }> {
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      titulo: 'Projeto Prompt',
      num_cenas: 2,
      canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao',
    }),
  })
  expect(res.status).toBe(201)
  const { projeto } = (await res.json()) as { projeto: { id: string } }
  const res_p = await fetch(`${base}/api/projetos/${projeto.id}/personagens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nome: 'Ana', descricao_visual: 'red-haired woman in a green jacket' }),
  })
  expect(res_p.status).toBe(201)
  // A rota de criação não aceita a ficha em inglês: o lado inglês entra direto no banco.
  inst.banco
    .prepare('UPDATE personagens SET descricao_visual_en = ? WHERE projeto_id = ? AND nome = ?')
    .run('red-haired woman in a green jacket', projeto.id, 'Ana')
  const agora = Date.now()
  inst.banco
    .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run('c1', projeto.id, 1, 'Ana walks along the beach at dawn', 'Ana walks along the beach at dawn', 'f'.repeat(20), agora)
  inst.banco
    .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run('c2', projeto.id, 2, 'An empty street', 'An empty street', 'e'.repeat(20), agora)
  return projeto
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rp-'))
  raiz = path.join(dir, 'raiz')
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
})

afterEach(async () => {
  await inst?.parar()
  comfy?.server.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('imagem-real-por-cena 4.3 — render integrado', () => {
  it('cena 1: grafo do klein, ficha e seed de Ana, negativo e esquema válido', async () => {
    instalar_checkpoint()
    await subir()
    const projeto = await criar_projeto_com_ana()
    const res = await fetch(`${base}/api/render/${projeto.id}/cena/1`, { method: 'POST' })
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`imagem:${projeto.id}:cena_1`])
    const [final] = await aguardar_jobs(inst, corpo.jobs)
    expect(final.status).toBe('concluido')

    expect(comfy.prompts).toHaveLength(1)
    const grafo = comfy.prompts[0]
    for (const p of comfy.prompts) expect(workflow_em_portugues(p)).toBe(false)
    expect(grafo['1'].inputs.unet_name).toBe('flux-2-klein-4b-fp8.safetensors')
    expect(grafo['4'].inputs.text).toContain('Ana')
    expect(grafo['4'].inputs.text).toContain('red-haired woman in a green jacket')
    expect(grafo['5'].class_type).toBe('ConditioningZeroOut') // D4: negativo zerado (cfg 1)
    const ana = inst.banco.prepare("SELECT seed FROM personagens WHERE nome = 'Ana'").get() as { seed: string }
    expect(grafo['9'].inputs.noise_seed).toBe(seed_de_hex(ana.seed))
    expect([grafo['6'].inputs.width, grafo['6'].inputs.height]).toEqual([1280, 720])
    expect(validar_grafo_comfyui(grafo)).toEqual([])
  })

  it('render de cena responde com o job de imagem; o vídeo é encadeado depois (video-ken-burns D-5)', async () => {
    instalar_checkpoint()
    await subir()
    const projeto = await criar_projeto_com_ana()
    const res = await fetch(`${base}/api/render/${projeto.id}/cena/2`, { method: 'POST' })
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`imagem:${projeto.id}:cena_2`])
    await aguardar_jobs(inst, corpo.jobs)
    const videos = listar_jobs(inst.banco).filter((j) => j.nome === 'render_video')
    expect(videos.map((j) => j.referencia)).toEqual([`video:${projeto.id}:cena_2`])
    await aguardar_jobs(inst, videos)
  })

  it('render de tudo foi removido: POST /api/render/:id responde 404', async () => {
    await subir()
    const projeto = await criar_projeto_com_ana()
    const res = await fetch(`${base}/api/render/${projeto.id}`, { method: 'POST' })
    expect(res.status).toBe(404)
    expect(listar_jobs(inst.banco)).toHaveLength(0)
  })

  it('kit imagem não instalado: 422 com sugestão, nenhum /prompt e nenhum job', async () => {
    await subir() // sem instalar_checkpoint()
    const projeto = await criar_projeto_com_ana()
    const res = await fetch(`${base}/api/render/${projeto.id}/cena/1`, { method: 'POST' })
    expect(res.status).toBe(422)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toContain('Imagem')
    expect(corpo.sugestao).toContain('tela Modelos')
    expect(comfy.prompts).toHaveLength(0)
    expect(listar_jobs(inst.banco)).toHaveLength(0)
  })
})
