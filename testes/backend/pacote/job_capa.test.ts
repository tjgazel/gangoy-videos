// pacote-publicacao · 4.3 · Jobs render_capa e compor_capa (D7) com ComfyUI e render fakes.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { pasta_episodio } from '../../../backend/nucleo/caminhos'
import { MARCA_PADRAO } from '../../../compartilhado/contratos/canal'
import { assinatura_capa, prompt_fundo_capa, semente_capa } from '../../../backend/pacote/capa_pacote'
import { criar_manipulador_compor_capa, criar_manipulador_render_capa } from '../../../backend/pacote/job_capa'
import type { OpcoesCapa } from '../../../backend/montagem/renderizador_capa'
import { na_url, rodar_job } from '../../apoio/rodar_job'
import { canal_semente } from '../../apoio/canal_semente'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const DIR_MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')

let server: Server
let url: string
let workflows: Array<Record<string, any>> = []

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/prompt') {
      const partes: Buffer[] = []
      req.on('data', (c) => partes.push(c))
      req.on('end', () => {
        workflows.push(JSON.parse(Buffer.concat(partes).toString()))
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ prompt_id: 'capa-id' }))
      })
      return
    }
    if (req.url === '/history/capa-id') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ 'capa-id': { status: { completed: true, status_str: 'success' }, outputs: { '9': { images: [{ filename: 'capa_00001_.png', subfolder: '', type: 'output' }] } } } }))
      return
    }
    if (req.url?.startsWith('/view?')) {
      res.writeHead(200, { 'Content-Type': 'image/png' })
      res.end(PNG_1X1)
      return
    }
    res.writeHead(404).end()
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => { server.close() })

let dir: string
let workspace: string
let banco: DatabaseSync
let chamadas: OpcoesCapa[]
const render_fake = vi.fn(async (op: OpcoesCapa) => { chamadas.push(op); writeFileSync(op.saida, 'JPEG') })

const marca = { ...MARCA_PADRAO, logo: 'canais/c1/logo.png' }
const params = () => ({
  alias: 'serie', numero: 2, workspace, capa_prompt: 'um farol', capa_texto: 'O FAROL', variacao: 3,
  estilo_visual: 'flat 2d', marca,
})
const pacote = () => banco.prepare('SELECT capa_assinatura FROM pacotes WHERE projeto_id = ? AND numero = 2').get('p1') as { capa_assinatura: string | null }

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'job-capa-'))
  workspace = path.join(dir, 'ws')
  mkdirSync(path.join(workspace, 'canais', 'c1'), { recursive: true })
  writeFileSync(path.join(workspace, 'canais', 'c1', 'logo.png'), PNG_1X1)
  banco = abrir_banco(path.join(dir, 'g.sqlite'), { dir_migrations: DIR_MIGRATIONS, log: () => {} })
  banco.prepare("INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id, formato) VALUES ('p1', 'S', 1, 1, ?, ?)").run(canal_semente(banco), formato_json_padrao_teste())
  banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p1', 2, 'E2', 'R')").run()
  banco.prepare("INSERT INTO pacotes (projeto_id, numero, capa_variacao, criado_em, atualizado_em) VALUES ('p1', 2, 3, 1, 1)").run()
  chamadas = []
  workflows = []
  render_fake.mockClear()
})
afterEach(() => { banco.close(); rmSync(dir, { recursive: true, force: true }) })

const render_capa = () => na_url(url, criar_manipulador_render_capa({ relogio: relogio_real, banco, renderizar: render_fake }))
const compor_capa = () => criar_manipulador_compor_capa({ banco, renderizar: render_fake })

describe('job render_capa', () => {
  it('pede 1280x720 com o prompt, a semente e o negativo da capa, grava o fundo e a capa e a assinatura', async () => {
    const job = await rodar_job(banco, 'render_capa', render_capa(), params(), { projeto_id: 'p1' })
    expect(job.status).toBe('concluido')
    const texto = JSON.stringify(workflows[0])
    expect(texto).toContain(prompt_fundo_capa('um farol', 'flat 2d'))
    expect(texto).toContain(String(semente_capa('p1', 2, 3)))
    expect(texto).toContain('1280')
    expect(texto).toContain('720')
    const pasta = pasta_episodio(workspace, 'serie', 2)
    expect(readFileSync(path.join(pasta, 'capa_fundo.png')).equals(PNG_1X1)).toBe(true)
    expect(readFileSync(path.join(pasta, 'capa.jpg'), 'utf8')).toBe('JPEG')
    expect(pacote().capa_assinatura).toBe(assinatura_capa({ prompt: 'um farol', variacao: 3, texto: 'O FAROL', marca }))
  })

  it('copia o logo do canal para a pasta de mídia do render', async () => {
    await rodar_job(banco, 'render_capa', render_capa(), params(), { projeto_id: 'p1' })
    const op = chamadas[0]
    expect(op.pasta_midia).toBe(pasta_episodio(workspace, 'serie', 2))
    expect(op.fundo).toBe('capa_fundo.png')
    expect(op.logo).toBeTruthy()
    expect(existsSync(path.join(op.pasta_midia, op.logo!))).toBe(true)
    expect(op.texto).toBe('O FAROL')
    expect(op.marca).toEqual(marca)
  })

  it('sem logo na marca (ou arquivo sumido), compõe sem logo', async () => {
    await rodar_job(banco, 'render_capa', render_capa(), { ...params(), marca: MARCA_PADRAO }, { projeto_id: 'p1' })
    expect(chamadas[0].logo).toBeNull()
  })

  it('o render falhando termina o job em erro e não grava assinatura', async () => {
    render_fake.mockRejectedValueOnce(new Error('sem navegador'))
    const job = await rodar_job(banco, 'render_capa', render_capa(), params(), { projeto_id: 'p1' })
    expect(job.status).toBe('erro')
    expect(pacote().capa_assinatura).toBeNull()
  })
})

describe('job compor_capa', () => {
  it('só compõe a partir do fundo existente, sem chamar o ComfyUI', async () => {
    const pasta = pasta_episodio(workspace, 'serie', 2)
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, 'capa_fundo.png'), PNG_1X1)
    const job = await rodar_job(banco, 'compor_capa', compor_capa(), { ...params(), capa_texto: 'NOVO' }, { projeto_id: 'p1' })
    expect(job.status).toBe('concluido')
    expect(workflows).toHaveLength(0)
    expect(readFileSync(path.join(pasta, 'capa.jpg'), 'utf8')).toBe('JPEG')
    expect(chamadas[0].texto).toBe('NOVO')
    expect(pacote().capa_assinatura).toBe(assinatura_capa({ prompt: 'um farol', variacao: 3, texto: 'NOVO', marca }))
  })

  it('sem o fundo, termina em erro', async () => {
    const job = await rodar_job(banco, 'compor_capa', compor_capa(), params(), { projeto_id: 'p1' })
    expect(job.status).toBe('erro')
    expect(render_fake).not.toHaveBeenCalled()
  })
})
