// video-ken-burns · 4.1 e 4.2 · Rotas de vídeo (por cena e pendentes) e encadeamento do vídeo ao
// fim da imagem em "Renderizar tudo". ComfyUI fake (imagem) e ffmpeg fake (vídeo).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { pasta_modelo, type ModeloCatalogo } from '../../../backend/modelos/catalogo_modelos'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import type { ExecutarFfmpeg } from '../../../backend/nucleo/executar_ffmpeg'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { aguardar_jobs, type RespostaJobs } from '../../apoio/aguardar_jobs'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { canal_padrao } from '../../apoio/canal_padrao'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

const TAMANHO = 64
const modelo: ModeloCatalogo = {
  id: 'ckpt_teste',
  nome: 'Checkpoint de teste',
  tipo: 'checkpoint',
  arquivo: 'ckpt_teste.safetensors',
  url: 'http://127.0.0.1:1/x',
  tamanho_bytes: TAMANHO,
  sha256: 'x',
}

// movimento-real-comfyui · 4.6 · Arquivos do pacote LTX no catálogo fake (nunca instalados aqui).
const pacote_ltx_fake: ModeloCatalogo[] = [
  { ...modelo, id: 'ltx_distilled_0_9_6', pacote: 'ltx', arquivo: 'ltx_fake.safetensors' },
  { ...modelo, id: 'ltx_t5xxl_fp8', tipo: 'text_encoder', pacote: 'ltx', arquivo: 'ltx_t5_fake.safetensors' },
]

// ComfyUI fake: devolve sempre sucesso, ou erro no /history quando `falhar` é true.
function criar_comfyui_fake(estado: { falhar: boolean }): Promise<{ server: Server; url: string }> {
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
        res.end(
          JSON.stringify({
            [id]: estado.falhar
              ? { status: { completed: false, status_str: 'error' }, outputs: {} }
              : {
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
      resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })
    })
  })
}

// ffmpeg fake: escreve o arquivo de saída (último argumento).
const ffmpeg_fake: ExecutarFfmpeg = async (args) => {
  writeFileSync(args[args.length - 1], 'mp4-falso')
}

let dir: string
let workspace: string
let inst: InstanciaServidor
let comfy: { server: Server; url: string }
let comfy_estado: { falhar: boolean }
let base: string

async function subir(): Promise<void> {
  comfy_estado = { falhar: false }
  comfy = await criar_comfyui_fake(comfy_estado)
  const raiz = path.join(dir, 'raiz')
  mkdirSync(pasta_modelo(modelo, raiz), { recursive: true })
  writeFileSync(path.join(pasta_modelo(modelo, raiz), modelo.arquivo), Buffer.alloc(TAMANHO, 1))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sem_gpu,
    url_comfyui: comfy.url,
    deps_modelos: { raiz, catalogo: [modelo, ...pacote_ltx_fake] },
    deps_video: { ffmpeg_binario: () => 'ffmpeg-falso', executar_ffmpeg: ffmpeg_fake },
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

async function criar_projeto(extra: Record<string, unknown> = {}): Promise<{ id: string; alias: string }> {
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: 'Projeto Video', modelo: 'm', num_cenas: 4, ...extra, canal_id: await canal_padrao(base) }),
  })
  expect(res.status).toBe(201)
  const { projeto } = (await res.json()) as { projeto: { id: string; alias: string } }
  return projeto
}

function gravar(alias: string, ordem: number, arquivo: string): void {
  const pasta = pasta_cena(workspace, alias, ordem)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, arquivo), 'x')
}

async function post(url: string, corpo?: unknown): Promise<Response> {
  return fetch(`${base}${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo ?? {}),
  })
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rv-'))
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
})

afterEach(async () => {
  await inst?.parar()
  comfy?.server.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('video-ken-burns 4.1 — rotas de vídeo', () => {
  it('videos_pendentes: só cenas com imagem e sem vídeo', async () => {
    await subir()
    const p = await criar_projeto()
    for (const o of [1, 2, 3]) gravar(p.alias, o, 'imagem.png')
    gravar(p.alias, 1, 'video.mp4')
    const res = await post(`/api/render/${p.id}/videos-pendentes`)
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`video:${p.id}:cena_2`, `video:${p.id}:cena_3`])
    const finais = await aguardar_jobs(inst, corpo.jobs)
    expect(finais.map((j) => j.status)).toEqual(['concluido', 'concluido'])
    expect(existsSync(path.join(pasta_cena(workspace, p.alias, 2), 'video.mp4'))).toBe(true)
    expect(listar_jobs(inst.banco).every((j) => j.nome === 'render_video')).toBe(true)
  })

  it('nada_pendente: 202 com lista vazia', async () => {
    await subir()
    const p = await criar_projeto()
    const res = await post(`/api/render/${p.id}/videos-pendentes`)
    expect(res.status).toBe(202)
    expect(((await res.json()) as RespostaJobs).jobs).toEqual([])
  })

  it('modo_movimento sem pesos: 422 de pesos (não "em breve") nas duas rotas', async () => {
    await subir()
    const p = await criar_projeto({ modo_video: 'movimento' })
    gravar(p.alias, 1, 'imagem.png')
    for (const url of [`/api/render/${p.id}/videos-pendentes`, `/api/render/${p.id}/cena/1/video`]) {
      const res = await post(url)
      expect(res.status).toBe(422)
      const erro = ((await res.json()) as { erro: string }).erro
      expect(erro).toContain('Faltam')
      expect(erro).not.toContain('em breve')
    }
    expect(listar_jobs(inst.banco)).toEqual([])
  })

  it('video_da_cena: refaz mesmo com vídeo; sem imagem → 422; cena inválida → 400', async () => {
    await subir()
    const p = await criar_projeto()
    gravar(p.alias, 1, 'imagem.png')
    gravar(p.alias, 1, 'video.mp4')
    const res = await post(`/api/render/${p.id}/cena/1/video`)
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`video:${p.id}:cena_1`])
    await aguardar_jobs(inst, corpo.jobs)

    const sem_imagem = await post(`/api/render/${p.id}/cena/4/video`)
    expect(sem_imagem.status).toBe(422)
    const fora = await post(`/api/render/${p.id}/cena/9/video`)
    expect(fora.status).toBe(400)
    const sem_projeto = await post(`/api/render/nao-existe/cena/1/video`)
    expect(sem_projeto.status).toBe(404)
  })
})

describe('video-ken-burns 4.2 — encadeamento em "Renderizar tudo"', () => {
  async function esperar_video(ref: string): Promise<void> {
    const job = listar_jobs(inst.banco).find((j) => j.referencia === ref)
    expect(job, `job ${ref} deve existir`).toBeDefined()
    expect((await inst.executor.aguardar(job!.id)).status).toBe('concluido')
  }

  it('renderizar_tudo_encadeia_video', async () => {
    await subir()
    const p = await criar_projeto({ num_cenas: 2 })
    const res = await post(`/api/render/${p.id}`)
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as RespostaJobs
    expect(corpo.jobs.map((j) => j.referencia)).toEqual([`imagem:${p.id}:cena_1`, `imagem:${p.id}:cena_2`])
    await aguardar_jobs(inst, corpo.jobs)
    await esperar_video(`video:${p.id}:cena_1`)
    await esperar_video(`video:${p.id}:cena_2`)
    expect(existsSync(path.join(pasta_cena(workspace, p.alias, 1), 'video.mp4'))).toBe(true)
  })

  it('imagem_em_erro: nenhum vídeo é enfileirado', async () => {
    await subir()
    comfy_estado.falhar = true
    const p = await criar_projeto({ num_cenas: 2 })
    const corpo = (await (await post(`/api/render/${p.id}`)).json()) as RespostaJobs
    const finais = await aguardar_jobs(inst, corpo.jobs)
    expect(finais.map((j) => j.status)).toEqual(['erro', 'erro'])
    expect(listar_jobs(inst.banco).some((j) => j.nome === 'render_video')).toBe(false)
  })

  it('modo_movimento: encadeia render_movimento, nunca render_video', async () => {
    await subir()
    const p = await criar_projeto({ num_cenas: 2, modo_video: 'movimento' })
    const corpo = (await (await post(`/api/render/${p.id}`)).json()) as RespostaJobs
    await aguardar_jobs(inst, corpo.jobs)
    const nomes = listar_jobs(inst.banco).map((j) => j.nome)
    expect(nomes.some((n) => n === 'render_video')).toBe(false)
    expect(nomes.filter((n) => n === 'render_movimento')).toHaveLength(2)
    for (const j of listar_jobs(inst.banco)) await inst.executor.aguardar(j.id)
  })
})

// voz-exclusiva-personagem · 3.1 · Bloqueio de vídeo sem voz (spec voz-tts).
describe('voz-exclusiva-personagem 3.1 — vídeo bloqueado sem voz de personagem', () => {
  async function projeto_rui(modo: 'personagens' | 'narrado'): Promise<{ id: string; alias: string }> {
    const p = await criar_projeto({ num_cenas: 2 })
    inst.banco.prepare('UPDATE projetos SET modo_voz = ? WHERE id = ?').run(modo, p.id)
    criar_personagem(inst.banco, p.id, { nome: 'Rui', descricao_visual: 'menino' })
    return p
  }

  it('Rui sem voz: 409 citando Rui nas duas rotas de vídeo e nenhum job', async () => {
    await subir()
    const p = await projeto_rui('personagens')
    gravar(p.alias, 1, 'imagem.png')
    for (const url of [`/api/render/${p.id}/cena/1/video`, `/api/render/${p.id}/videos-pendentes`]) {
      const res = await post(url)
      expect(res.status, url).toBe(409)
      expect(((await res.json()) as { erro: string }).erro).toContain('Rui')
    }
    expect(listar_jobs(inst.banco)).toEqual([])
  })

  it('modo narrado e depois da voz: vídeo aceito', async () => {
    await subir()
    const narrado = await projeto_rui('narrado')
    gravar(narrado.alias, 1, 'imagem.png')
    expect((await post(`/api/render/${narrado.id}/cena/1/video`)).status).toBe(202)
    const p = await projeto_rui('personagens')
    gravar(p.alias, 1, 'imagem.png')
    inst.banco.prepare("UPDATE personagens SET voz = 'voz_rui' WHERE projeto_id = ?").run(p.id)
    expect((await post(`/api/render/${p.id}/cena/1/video`)).status).toBe(202)
    for (const j of listar_jobs(inst.banco)) await inst.executor.aguardar(j.id)
  })

  it('imagens liberadas: a imagem conclui e não encadeia o vídeo enquanto Rui está sem voz', async () => {
    await subir()
    const p = await projeto_rui('personagens')
    const res = await post(`/api/render/${p.id}`)
    expect(res.status).toBe(202)
    const finais = await aguardar_jobs(inst, ((await res.json()) as RespostaJobs).jobs)
    expect(finais.map((j) => j.status)).toEqual(['concluido', 'concluido'])
    expect(listar_jobs(inst.banco).some((j) => j.nome === 'render_video')).toBe(false)
  })
})
