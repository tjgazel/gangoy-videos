// episodio-editavel · 2.4 · `render_imagem` enfileira o vídeo da cena só no
// sucesso (nada em erro). ComfyUI fake local; executor fake que só registra os pedidos.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { criar_manipuladores } from '../../../backend/fila/manipuladores_jobs'
import { criar_projeto } from '../../../backend/projetos/projetos'
import { relogio_real } from '../../../backend/nucleo/relogio'
import type { ExecutorJobs, PedidoJob } from '../../../backend/fila/executor_jobs'
import { rodar_job } from '../../apoio/rodar_job'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { canal_semente } from '../../apoio/canal_semente'

let comfy: Server
let url_ok = ''
let url_fora = ''
let ws: string
let tmp: BancoTemporario

beforeAll(async () => {
  comfy = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/prompt') {
      req.resume()
      req.on('end', () => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ prompt_id: 'p1' })))
      return
    }
    if (req.url?.startsWith('/history/')) {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ p1: { status: { completed: true, status_str: 'success' }, outputs: { '9': { images: [{ filename: 'c.png', subfolder: '', type: 'output' }] } } } }))
      return
    }
    if (req.url?.startsWith('/view?')) {
      res.writeHead(200, { 'Content-Type': 'image/png' }).end(Buffer.from('PNG'))
      return
    }
    res.writeHead(404).end()
  })
  await new Promise<void>((r) => comfy.listen(0, '127.0.0.1', r))
  url_ok = `http://127.0.0.1:${(comfy.address() as AddressInfo).port}`
  const morto = http.createServer()
  await new Promise<void>((r) => morto.listen(0, '127.0.0.1', r))
  url_fora = `http://127.0.0.1:${(morto.address() as AddressInfo).port}`
  morto.close()
  ws = mkdtempSync(path.join(tmpdir(), 'gangoy-cv-ws-'))
  tmp = banco_temporario()
})

afterAll(() => {
  comfy.close()
  tmp.fechar()
  rmSync(ws, { recursive: true, force: true })
})

function preparar(url_comfyui: string) {
  const pedidos: PedidoJob[] = []
  const executor = { enfileirar: (p: PedidoJob) => (pedidos.push(p), { id: `j${pedidos.length}` }) } as unknown as ExecutorJobs
  const projeto = criar_projeto(tmp.banco, {
    canal_id: canal_semente(tmp.banco),
    titulo: 'Com vídeo', descricao: 'd', modelo: 'm', estilo: null, resolucao: '720p',
    duracao_cena_s: 5, num_cenas: 1, modo_voz: 'narrado', voz_narrador: 'pf_dora',
  })
  tmp.banco
    .prepare('INSERT INTO cenas (projeto_id, ordem, descricao, seed, criado_em) VALUES (?, 1, ?, ?, ?)')
    .run(projeto.id, 'Cena', 'abcdef0123456789', Date.now())
  const registro = criar_manipuladores({
    banco: tmp.banco, relogio: relogio_real, url_ollama: 'http://127.0.0.1:1', url_comfyui, obter_executor: () => executor,
  })
  const parametros = {
    alias: projeto.alias, ordem: 1, prompt: 'p', negativo: '', seed: 1, checkpoint: 'c.safetensors',
    lora: null, workspace: ws,
  }
  return { pedidos, projeto, parametros, manipulador: registro.render_imagem! }
}

describe('episodio-editavel 2.4 — render_imagem encadeia o vídeo', () => {
  it('sucesso: enfileira o vídeo da cena', async () => {
    const { pedidos, projeto, parametros, manipulador } = preparar(url_ok)
    const job = await rodar_job(tmp.banco, 'render_imagem', manipulador, parametros, { projeto_id: projeto.id })
    expect(job.status).toBe('concluido')
    expect(pedidos.map((p) => [p.nome, p.referencia])).toEqual([['render_video', `video:${projeto.id}:cena_1`]])
  })

  it('erro: não enfileira nada', async () => {
    const { pedidos, projeto, parametros, manipulador } = preparar(url_fora)
    const job = await rodar_job(tmp.banco, 'render_imagem', manipulador, parametros, { projeto_id: projeto.id })
    expect(job.status).toBe('erro')
    expect(pedidos).toEqual([])
  })
})
