// referencias-visuais · 3.3 · Job `render_referencia` (spec referencias-visuais "Candidatas de referência da ficha"):
// ComfyUI falso em porta efêmera (http real, sem mock de fetch). Grafo do klein sem `LoadImage` no tamanho do tipo,
// `candidata_<n>.png` + linha da candidata ao concluir; falha em pt-BR; cancelado não grava.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { pasta_ficha } from '../../../backend/nucleo/caminhos'
import { criar_job } from '../../../backend/fila/fila_jobs'
import { executar_como_job, type ApoioJob } from '../../../backend/fila/ciclo_job'
import { criar_manipuladores } from '../../../backend/fila/manipuladores_jobs'
import { criar_manipulador_render_referencia } from '../../../backend/midia/job_render_referencia'
import { criar_projeto } from '../../../backend/projetos/projetos'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { criar_relogio_falso } from '../../apoio/relogio_falso'
import { na_url, rodar_job } from '../../apoio/rodar_job'
import { canal_semente } from '../../apoio/canal_semente'

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

interface ComfyFake {
  server: Server
  url: string
  prompts: Array<Record<string, { class_type: string; inputs: Record<string, unknown> }>>
  interrupcoes: () => number
}

function criar_comfyui_fake(conclui_no = 1): Promise<ComfyFake> {
  let polls = 0
  let interrupcoes = 0
  const prompts: ComfyFake['prompts'] = []
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/prompt') {
        let corpo = ''
        req.on('data', (c) => (corpo += c))
        req.on('end', () => {
          prompts.push((JSON.parse(corpo) as { prompt: ComfyFake['prompts'][number] }).prompt)
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ prompt_id: 'ref-id' }))
        })
        return
      }
      if (req.method === 'POST' && req.url === '/interrupt') {
        interrupcoes++
        res.writeHead(200).end()
        return
      }
      if (req.url === '/history/ref-id') {
        polls++
        res.writeHead(200, { 'Content-Type': 'application/json' })
        if (polls < conclui_no) return void res.end('{}')
        res.end(
          JSON.stringify({
            'ref-id': {
              status: { completed: true, status_str: 'success' },
              outputs: { '13': { images: [{ filename: 'ref_00001_.png', subfolder: '', type: 'output' }] } },
            },
          }),
        )
        return
      }
      if (req.url?.startsWith('/view?') && req.url.includes('ref_00001_.png')) {
        res.writeHead(200, { 'Content-Type': 'image/png' })
        res.end(PNG_1X1)
        return
      }
      res.writeHead(404).end()
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, prompts, interrupcoes: () => interrupcoes })
    })
  })
}

async function url_fora_do_ar(): Promise<string> {
  const s = http.createServer()
  await new Promise<void>((resolve) => s.listen(0, '127.0.0.1', resolve))
  const porta = (s.address() as AddressInfo).port
  s.close()
  return `http://127.0.0.1:${porta}`
}

let dir: string
let workspace: string
let banco: DatabaseSync
let projeto_id: string
let ficha_id: string
const fakes: ComfyFake[] = []

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-jobref-'))
  workspace = path.join(dir, 'ws')
  banco = abrir_banco(path.join(dir, 'teste.sqlite'), { log: () => {} })
  const projeto = criar_projeto(banco, {
    titulo: 'Série', descricao: 'd', resolucao: '720p', duracao_cena_s: 5, num_cenas: 1,
    modo_voz: 'narrado', voz_narrador: 'pf_dora', canal_id: canal_semente(banco), visual: 'desenho_2d',
  })
  projeto_id = projeto.id
  ficha_id = criar_personagem(banco, projeto.id, { nome: 'Ana', descricao_visual: 'Ana', genero: 'feminino', voz: null }).id
})
afterEach(() => {
  for (const f of fakes.splice(0)) f.server.close()
})
afterAll(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

async function fake(conclui_no = 1): Promise<ComfyFake> {
  const f = await criar_comfyui_fake(conclui_no)
  fakes.push(f)
  return f
}

const dados = (indice: number, extra: Record<string, unknown> = {}) => ({
  ficha_id, alias: 'serie', workspace, indice,
  prompt: 'Full body character reference. a young woman with a red scarf.',
  negativo: 'blurry', seed: 123456 + indice, largura: 832, altura: 1216, assinatura: `sig-${indice}`,
  ...extra,
})
const referencia = (indice: number) => `ref_visual:${ficha_id}:${indice}`
const manipulador = (url: string) => na_url(url, criar_manipulador_render_referencia({ relogio: relogio_real, banco }))
const linha = (indice: number) =>
  banco.prepare('SELECT assinatura, seed, criada_em FROM candidatas_referencia WHERE personagem_id = ? AND indice = ?').get(ficha_id, indice) as
    | { assinatura: string; seed: string; criada_em: number }
    | undefined

describe('job render_referencia', () => {
  it('grafo do klein sem LoadImage, no tamanho do tipo; grava candidata_<n>.png e a linha da candidata', async () => {
    const comfy = await fake()
    const job = await rodar_job(banco, 'render_referencia', manipulador(comfy.url), dados(2), { projeto_id, referencia: referencia(2) })
    expect(job.status).toBe('concluido')
    expect(job.progresso).toBe(100)

    const grafo = comfy.prompts[0]
    const tipos = Object.values(grafo).map((n) => n.class_type)
    expect(tipos).toContain('UNETLoader')
    expect(tipos).toContain('SamplerCustomAdvanced')
    expect(tipos).not.toContain('LoadImage')
    expect(tipos).not.toContain('ReferenceLatent')
    const latente = Object.values(grafo).find((n) => n.class_type === 'EmptyFlux2LatentImage')!
    expect(latente.inputs).toMatchObject({ width: 832, height: 1216 })
    expect(Object.values(grafo).find((n) => n.class_type === 'RandomNoise')!.inputs.noise_seed).toBe(123458)

    const arquivo = path.join(pasta_ficha(workspace, 'serie', ficha_id), 'candidata_2.png')
    expect(readFileSync(arquivo).equals(PNG_1X1)).toBe(true)
    expect(linha(2)).toMatchObject({ assinatura: 'sig-2', seed: '123458' })
    expect(linha(2)!.criada_em).toBeGreaterThan(0)
  })

  it('refazer o mesmo índice substitui o arquivo e a linha', async () => {
    const comfy = await fake()
    await rodar_job(banco, 'render_referencia', manipulador(comfy.url), dados(3), { referencia: referencia(3) })
    await rodar_job(banco, 'render_referencia', manipulador(comfy.url), dados(3, { assinatura: 'nova', seed: 99 }), { referencia: referencia(3) })
    expect(linha(3)).toMatchObject({ assinatura: 'nova', seed: '99' })
    expect(banco.prepare('SELECT count(*) AS n FROM candidatas_referencia WHERE indice = 3').get()).toEqual({ n: 1 })
  })

  it('ComfyUI fora do ar: job em erro com mensagem e sugestão em pt-BR; nada gravado', async () => {
    const job = await rodar_job(banco, 'render_referencia', manipulador(await url_fora_do_ar()), dados(4), { referencia: referencia(4) })
    expect(job.status).toBe('erro')
    expect(job.mensagem).toMatch(/ComfyUI/)
    expect(job.sugestao).toBeTruthy()
    expect(existsSync(path.join(pasta_ficha(workspace, 'serie', ficha_id), 'candidata_4.png'))).toBe(false)
    expect(linha(4)).toBeUndefined()
  })

  it('parâmetros incompletos: erro em pt-BR', async () => {
    const comfy = await fake()
    const job = await rodar_job(banco, 'render_referencia', manipulador(comfy.url), { alias: 'serie' })
    expect(job.status).toBe('erro')
    expect(job.mensagem).toMatch(/referência/i)
  })

  it('cancelado durante a geração: interrompe o ComfyUI e não grava', async () => {
    const comfy = await fake(99)
    const relogio = criar_relogio_falso()
    const m = manipulador(comfy.url)
    const job = criar_job(banco, { nome: 'render_referencia', parametros: dados(1) })
    const ctl = new AbortController()
    let gerando = 0
    const execucao = executar_como_job({ banco, relogio }, { job_id: job.id, signal: ctl.signal }, (apoio: ApoioJob) =>
      m({ ...apoio, reportar: (p, etapa) => { if (etapa === 'Gerando imagem') gerando++; apoio.reportar(p, etapa) } }),
    )
    await vi.waitFor(() => expect(gerando).toBe(1))
    ctl.abort()
    const final = await execucao
    expect(final!.status).toBe('interrompido')
    expect(comfy.interrupcoes()).toBe(1)
    expect(existsSync(path.join(pasta_ficha(workspace, 'serie', ficha_id), 'candidata_1.png'))).toBe(false)
    expect(linha(1)).toBeUndefined()
  })

  it('fica registrado em criar_manipuladores', () => {
    const registro = criar_manipuladores({ banco, relogio: relogio_real, url_ollama: 'http://127.0.0.1:1' })
    expect(typeof registro.render_referencia).toBe('function')
  })
})
