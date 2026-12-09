// F2 · T-4 · Rotas de render e export (specs: render-comfyui, export-video,
// telas-projeto — nível E2E da API):
//  - GET /api/loras: com ComfyUI fake → nomes dos LoRAs; ComfyUI mudo → []
//  - POST /api/render/:id/cena/:ordem: imagem + vídeo gravados no workspace
//    (projetos/<alias>/cena_<n>/{imagem.png,video.mp4}) + jobs na fila
//  - POST /api/render/:id: todas as cenas do projeto
//  - POST /api/exportar/:id: video_final.mp4 na raiz do projeto; sem clipe →
//    422 com as cenas faltantes (job não é enfileirado)
//  - validações: cena fora do range do projeto → 400; duracao_s fora de 3-6 → 400
// ComfyUI: fake http.createServer (padrão F0 T-12); ffmpeg: fake injetado.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { esquema_estado_render } from '../../../compartilhado/contratos/estado_render'
import { pasta_modelo, type ModeloCatalogo } from '../../../backend/modelos/catalogo_modelos'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { aguardar_jobs, type RespostaJobs } from '../../apoio/aguardar_jobs'
import { canal_padrao } from '../../apoio/canal_padrao'

const PNG_FAKE = Buffer.from('PNG_F2_E2E')
const MP4_FAKE = Buffer.from('MP4_F2_E2E')

function criar_comfyui_fake(): Promise<{ server: Server; url: string }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/prompt') {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ prompt_id: 'f2-e2e-' + Math.floor(Math.random() * 1e9) }))
        return
      }
      if (req.url?.startsWith('/history/')) {
        const id = req.url.slice('/history/'.length)
        // O job decide o destino (imagem.png ou video.mp4); o fake devolve um
        // arquivo genérico em ambos os casos.
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify({
            [id]: {
              status: { completed: true, status_str: 'success' },
              outputs: { '9': { images: [{ filename: 'cena_e2e.png', subfolder: '', type: 'output' }] } },
            },
          }),
        )
        return
      }
      if (req.url?.startsWith('/view?') && req.url.includes('cena_e2e.png')) {
        res.writeHead(200, { 'Content-Type': 'image/png' })
        res.end(PNG_FAKE)
        return
      }
      if (req.url === '/api/object_info/LoraLoader') {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify({
            LoraLoader: { input: { required: { lora_name: [['anime.safetensors', 'pelicula.safetensors']] } } },
          }),
        )
        return
      }
      res.writeHead(404).end()
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({ server, url: `http://127.0.0.1:${port}` })
    })
  })
}

const MODELO_FAKE: ModeloCatalogo = {
  id: 'ckpt_f2',
  nome: 'Checkpoint F2',
  tipo: 'checkpoint',
  arquivo: 'ckpt_f2.safetensors',
  url: 'http://127.0.0.1:1/x',
  tamanho_bytes: 64,
  sha256: 'x',
}

let dir_app: string
let raiz_modelos: string
let workspace: string
let inst: InstanciaServidor | null = null
let base: string
let comfyui_fake: { server: Server; url: string } | null = null

function pasta_projeto(alias: string): string {
  return path.join(workspace, 'projetos', alias)
}

beforeAll(async () => {
  comfyui_fake = await criar_comfyui_fake()
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-f2-e2e-app-'))
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-f2-e2e-ws-'))

  // ffmpeg fake: escreve o arquivo de saída (último argumento, na pasta de contorno).
  const ffmpeg_fake = async (_binario: string, args: string[]): Promise<void> => {
    writeFileSync(args[args.length - 1], MP4_FAKE)
  }

  // Checkpoint falso instalado numa raiz temporária (o render confere antes do 202).
  raiz_modelos = path.join(dir_app, 'raiz')
  mkdirSync(pasta_modelo(MODELO_FAKE, raiz_modelos), { recursive: true })
  writeFileSync(path.join(pasta_modelo(MODELO_FAKE, raiz_modelos), MODELO_FAKE.arquivo), Buffer.alloc(MODELO_FAKE.tamanho_bytes, 1))

  inst = criar_servidor({
    caminho_banco: path.join(dir_app, 'teste.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama: 'http://127.0.0.1:1', // Ollama: nenhuma rota de teste usa chat
    url_comfyui: comfyui_fake.url,
    ffmpeg: ffmpeg_fake,
    deps_modelos: { raiz: raiz_modelos, catalogo: [MODELO_FAKE] },
    // video-ken-burns: o vídeo encadeado usa um ffmpeg fake (escreve o arquivo de saída).
    deps_video: {
      ffmpeg_binario: () => 'ffmpeg-falso',
      executar_ffmpeg: async (args) => { writeFileSync(args[args.length - 1], MP4_FAKE) },
    },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`

  // Workspace explícito (temp) — o render grava projetos/<alias>/... aqui.
  const res_ws = await fetch(`${base}/api/workspace`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caminho: workspace }),
  })
  expect(res_ws.status).toBe(200)
})

afterAll(() => {
  void inst?.parar()
  comfyui_fake?.server.close()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* já removido */ }
  try { rmSync(workspace, { recursive: true, force: true }) } catch { /* já removido */ }
})

// O render só gera imagens (D11): grava clipes falsos para os testes de exportação/estado.
function gravar_clipes(alias: string, ordens: number[]): void {
  for (const ordem of ordens) {
    writeFileSync(path.join(pasta_projeto(alias), `cena_${ordem}`, 'video.mp4'), MP4_FAKE)
  }
}

async function criar_projeto(titulo: string, num_cenas = 2): Promise<{ id: string; alias: string }> {
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo, modelo: 'qwen3.8:27b', num_cenas, duracao_cena_s: 5, canal_id: await canal_padrao(base) }),
  })
  expect(res.status).toBe(201)
  const corpo = (await res.json()) as { projeto: { id: string; alias: string } }
  return corpo.projeto
}

describe('F2 T-4 — rotas render/export/LoRAs (E2E)', () => {
  it('GET /api/loras: nomes do ComfyUI fake', async () => {
    const res = await fetch(`${base}/api/loras`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { loras: string[] }
    expect(corpo.loras).toContain('anime.safetensors')
    expect(corpo.loras).toContain('pelicula.safetensors')
  })

  it('POST /api/render/:id/cena/1: imagem.png na pasta da cena + vídeo encadeado ao fim da imagem', async () => {
    const projeto = await criar_projeto('Render cena unica')
    const res = await fetch(`${base}/api/render/${projeto.id}/cena/1`, { method: 'POST' })
    const texto = await res.text().catch(() => '')
    expect(res.status, `render da cena 1 deve devolver 202 (corpo: ${texto.slice(0, 160)})`).toBe(202)
    const corpo = JSON.parse(texto) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`imagem:${projeto.id}:cena_1`])
    await aguardar_jobs(inst!, corpo.jobs)

    const pasta = path.join(pasta_projeto(projeto.alias), 'cena_1')
    expect(existsSync(path.join(pasta, 'imagem.png')), 'imagem.png na cena').toBe(true)

    const jobs = listar_jobs(inst!.banco)
    expect(jobs.some((j) => j.nome === 'render_imagem' && j.status === 'concluido')).toBe(true)
    const video = jobs.find((j) => j.nome === 'render_video')
    expect(video?.referencia).toBe(`video:${projeto.id}:cena_1`)
    expect((await inst!.executor.aguardar(video!.id)).status).toBe('concluido')
    expect(existsSync(path.join(pasta, 'video.mp4')), 'video.mp4 na cena').toBe(true)
  })

  it('POST /api/render/:id (tudo): renderiza as cenas 1 e 2', async () => {
    const projeto = await criar_projeto('Render tudo duplo')
    const res = await fetch(`${base}/api/render/${projeto.id}`, { method: 'POST' })
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([
      `imagem:${projeto.id}:cena_1`,
      `imagem:${projeto.id}:cena_2`,
    ])
    const finais = await aguardar_jobs(inst!, corpo.jobs)
    expect(finais.map((j) => j.status)).toEqual(['concluido', 'concluido'])
    expect(finais.every((j) => j.projeto_id === projeto.id)).toBe(true)

    for (const ordem of [1, 2]) {
      const pasta = path.join(pasta_projeto(projeto.alias), `cena_${ordem}`)
      expect(existsSync(path.join(pasta, 'imagem.png'))).toBe(true)
    }
  })

  it('POST /api/render/:id/cena/99: cena fora do range do projeto → 400', async () => {
    const projeto = await criar_projeto('Render invalido')
    const res = await fetch(`${base}/api/render/${projeto.id}/cena/99`, { method: 'POST' })
    expect(res.status).toBe(400)
  })

  it('POST /api/exportar/:id: video_final.mp4 na raiz + job exportar concluido', async () => {
    const projeto = await criar_projeto('Exportar tudo')
    const res_render = await fetch(`${base}/api/render/${projeto.id}`, { method: 'POST' })
    expect(res_render.status).toBe(202)
    await aguardar_jobs(inst!, ((await res_render.json()) as RespostaJobs).jobs)
    gravar_clipes(projeto.alias, [1, 2])

    const res = await fetch(`${base}/api/exportar/${projeto.id}`, { method: 'POST' })
    // Lê o corpo UMA única vez (o body do fetch não pode ser consumido 2x).
    const texto = await res.text()
    expect(res.status, `exportar deve devolver 202 (corpo: ${texto.slice(0, 160)})`).toBe(202)
    const corpo = JSON.parse(texto) as RespostaJobs
    expect(corpo.jobs).toEqual([{ id: expect.any(String), referencia: `export:${projeto.id}:final` }])
    const [job] = await aguardar_jobs(inst!, corpo.jobs)
    expect(job.status).toBe('concluido')
    expect(job.nome).toBe('exportar')
    expect(job.projeto_id).toBe(projeto.id)
    expect(job.referencia).toBe(`export:${projeto.id}:final`)

    const esperado = path.join(pasta_projeto(projeto.alias), 'video_final.mp4')
    expect(existsSync(esperado), 'video_final.mp4 criado').toBe(true)
  })

  it('GET /api/projetos/:id/estado-render: por cena + MP4 final com caminho e tamanho', async () => {
    const projeto = await criar_projeto('Estado render')

    // Nada renderizado ainda: todas as cenas sem imagem/vídeo, sem final.
    const r0 = await fetch(`${base}/api/projetos/${projeto.id}/estado-render`)
    expect(r0.status).toBe(200)
    const corpo0 = (await r0.json()) as {
      cenas: Array<{ ordem: number; imagem: boolean; imagem_atualizada_em: number | null; video: boolean }>
      final: { presente: boolean; caminho: string | null; tamanho_bytes: number | null }
    }
    expect(corpo0.cenas).toHaveLength(2)
    expect(corpo0.cenas.every((c) => !c.imagem && !c.video), 'tudo ausente no início').toBe(true)
    expect(corpo0.cenas.every((c) => c.imagem_atualizada_em === null), 'sem versão sem imagem').toBe(true)
    expect(corpo0.final.presente).toBe(false)
    expect(corpo0.final.caminho).toBeNull()

    // Após renderizar: as duas cenas têm imagem e vídeo.
    const render = await fetch(`${base}/api/render/${projeto.id}`, { method: 'POST' })
    expect(render.status).toBe(202)
    await aguardar_jobs(inst!, ((await render.json()) as RespostaJobs).jobs)
    gravar_clipes(projeto.alias, [1, 2])
    const r1 = await fetch(`${base}/api/projetos/${projeto.id}/estado-render`)
    const corpo1 = (await r1.json()) as {
      cenas: Array<{ imagem: boolean; imagem_atualizada_em: number | null; video: boolean }>
      final: { presente: boolean }
    }
    expect(esquema_estado_render.safeParse({ alias: projeto.alias, ...corpo1 }).success, 'esquema zod valida').toBe(true)
    expect(corpo1.cenas.every((c) => typeof c.imagem_atualizada_em === 'number'), 'versão numérica da imagem').toBe(true)
    expect(corpo1.cenas.every((c) => c.imagem && c.video), 'imagens e vídeos presentes').toBe(true)
    expect(corpo1.final.presente).toBe(false)

    // Após exportar: final presente com caminho em video_final.mp4 e tamanho > 0.
    const exportar = await fetch(`${base}/api/exportar/${projeto.id}`, { method: 'POST' })
    expect(exportar.status).toBe(202)
    await aguardar_jobs(inst!, ((await exportar.json()) as RespostaJobs).jobs)
    const r2 = await fetch(`${base}/api/projetos/${projeto.id}/estado-render`)
    const corpo2 = (await r2.json()) as {
      final: { presente: boolean; caminho: string | null; tamanho_bytes: number | null }
    }
    expect(corpo2.final.presente).toBe(true)
    expect(corpo2.final.caminho).toContain('video_final.mp4')
    expect(corpo2.final.tamanho_bytes).toBeGreaterThan(0)
  })

  it('GET /api/projetos/:id/estado-render: projeto inexistente → 404', async () => {
    const res = await fetch(`${base}/api/projetos/nao-existe/estado-render`)
    expect(res.status).toBe(404)
  })

  it('POST /api/exportar/:id sem clipe: 422 com as cenas faltantes e sem job novo', async () => {
    const projeto = await criar_projeto('Exportar vazio')
    const antes = listar_jobs(inst!.banco).filter((j) => j.nome === 'exportar').length

    const res = await fetch(`${base}/api/exportar/${projeto.id}`, { method: 'POST' })
    expect(res.status).toBe(422)
    const corpo = (await res.json()) as { erro: string; sugestao: string; problemas: Array<{ campo: string; mensagem: string }> }
    expect(corpo.erro).toContain('cena_1')
    expect(corpo.problemas).toEqual([
      { campo: 'cena_1', mensagem: 'sem video.mp4' },
      { campo: 'cena_2', mensagem: 'sem video.mp4' },
    ])
    expect(corpo.sugestao).toBeTruthy()

    const depois = listar_jobs(inst!.banco).filter((j) => j.nome === 'exportar').length
    expect(depois, 'job exportar NÃO enfileirado (spec)').toBe(antes)
  })

  it('POST /api/render/:id: opções inválidas → 400 sem job novo', async () => {
    const projeto = await criar_projeto('Render opcao invalida')
    const antes = listar_jobs(inst!.banco).length
    const res = await fetch(`${base}/api/render/${projeto.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ duracao_s: 99 }),
    })
    expect(res.status).toBe(400)
    expect(listar_jobs(inst!.banco).length).toBe(antes)
  })

  it('projetos inexistentes: 404 nas rotas render e exportar', async () => {
    const res1 = await fetch(`${base}/api/render/nao-existe/cena/1`, { method: 'POST' })
    expect(res1.status).toBe(404)
    const res2 = await fetch(`${base}/api/exportar/nao-existe`, { method: 'POST' })
    expect(res2.status).toBe(404)
  })
})
