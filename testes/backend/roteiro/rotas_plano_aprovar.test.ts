// resumo-geral-aprovado 1.3 · `POST /api/projetos/:id/plano/aprovar`: grava a aprovação e gera só o episódio 1.
// O Ollama é um servidor HTTP fake; o servidor e o banco são temporários.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { definir_modelo_de_teste } from '../../apoio/auxiliar_enredo'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { canal_padrao } from '../../apoio/canal_padrao'

const TOKEN = 'token-de-teste'
let dir: string
let inst: InstanciaServidor
let ollama: Server
let base: string
let id: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-aprovar-'))
  ollama = http.createServer((req, res) => {
    req.resume()
    req.on('end', () => {
      const cenas = [{ ordem: 1, descricao: 'Cena', texto_fala: 'Fala.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 4 }]
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ message: { role: 'assistant', content: JSON.stringify({ ok: true, cenas }) } }))
    })
  })
  await new Promise<void>((r) => ollama.listen(0, '127.0.0.1', r))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: `http://127.0.0.1:${(ollama.address() as AddressInfo).port}`,
    url_comfyui: 'http://127.0.0.1:1',
    seguranca: { token: TOKEN, origens: [] },
  })
  definir_modelo_de_teste(inst.banco)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Gangoy-Token': TOKEN },
    body: JSON.stringify({ titulo: 'Projeto Aprovar', num_cenas: 6, canal_id: await canal_padrao(base, { 'X-Gangoy-Token': TOKEN }), formato_id: 'pronto:ficcao' }),
  })
  id = ((await res.json()) as { projeto: { id: string } }).projeto.id
})

afterEach(async () => {
  await inst?.parar()
  await new Promise((r) => ollama.close(r))
  rmSync(dir, { recursive: true, force: true })
})

function aprovar(): Promise<Response> {
  return fetch(`${base}/api/projetos/${id}/plano/aprovar`, { method: 'POST', headers: { 'X-Gangoy-Token': TOKEN } })
}

function plano3(): void {
  for (let n = 1; n <= 3; n++) {
    inst.banco
      .prepare('INSERT INTO episodios (projeto_id, numero, titulo, resumo, blocos) VALUES (?, ?, ?, ?, ?)')
      .run(id, n, `Ep ${n}`, `Resumo ${n}`, JSON.stringify(['Momento 1.', 'Momento 2.']))
  }
}

async function aguardar_fila_vazia(): Promise<void> {
  for (let i = 0; i < 200; i++) {
    const { n } = inst.banco.prepare("SELECT COUNT(*) AS n FROM jobs WHERE projeto_id = ? AND status IN ('pendente', 'executando')").get(id) as { n: number }
    if (n === 0) return
    await new Promise((r) => setTimeout(r, 25))
  }
  throw new Error('a fila não esvaziou')
}

function cenas_do(ep: number): number {
  return (inst.banco.prepare('SELECT COUNT(*) AS n FROM cenas WHERE projeto_id = ? AND episodio = ?').get(id, ep) as { n: number }).n
}

function total_jobs(): number {
  return (inst.banco.prepare('SELECT COUNT(*) AS n FROM jobs WHERE projeto_id = ?').get(id) as { n: number }).n
}

describe('resumo-geral-aprovado 1.3 — aprovar o plano', () => {
  it('aprova um plano de 3 episódios: grava a data e gera só o episódio 1', async () => {
    plano3()
    const res = await aprovar()
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as { jobs: Array<{ id: string; referencia: string }> }
    expect(corpo.jobs).toHaveLength(1)
    expect(corpo.jobs[0].referencia).toBe(`enredo:${id}:ep_1_b1`)
    await aguardar_fila_vazia()
    const { plano_aprovado_em } = inst.banco.prepare('SELECT plano_aprovado_em FROM projetos WHERE id = ?').get(id) as { plano_aprovado_em: number | null }
    expect(plano_aprovado_em).toBeGreaterThan(0)
    expect(cenas_do(1)).toBeGreaterThan(0)
    expect(cenas_do(2)).toBe(0)
    expect(cenas_do(3)).toBe(0)
    const refs = inst.banco.prepare('SELECT referencia FROM jobs WHERE projeto_id = ?').all(id) as Array<{ referencia: string }>
    expect(refs.every((j) => /:ep_1_b\d+$/.test(j.referencia))).toBe(true)
  })

  it('projeto inexistente → 404', async () => {
    const res = await fetch(`${base}/api/projetos/nao-existe/plano/aprovar`, { method: 'POST', headers: { 'X-Gangoy-Token': TOKEN } })
    expect(res.status).toBe(404)
  })

  it('sem plano → 422 e sem job', async () => {
    expect((await aprovar()).status).toBe(422)
    expect(total_jobs()).toBe(0)
  })

  it('job de enredo ativo → 409, sem aprovar e sem job novo', async () => {
    plano3()
    inst.banco
      .prepare("INSERT INTO jobs (id, nome, gpu, prioridade, status, referencia, projeto_id, criado_em) VALUES ('j1', 'gerar_enredo', NULL, 'interativo', 'executando', ?, ?, 1)")
      .run(`enredo:${id}:final`, id)
    expect((await aprovar()).status).toBe(409)
    expect(total_jobs()).toBe(1)
    expect((inst.banco.prepare('SELECT plano_aprovado_em FROM projetos WHERE id = ?').get(id) as { plano_aprovado_em: number | null }).plano_aprovado_em).toBeNull()
  })

  it('aprovar de novo → 200 com jobs vazio e sem job novo', async () => {
    plano3()
    expect((await aprovar()).status).toBe(202)
    await aguardar_fila_vazia()
    const antes = total_jobs()
    const res = await aprovar()
    expect(res.status).toBe(200)
    expect(((await res.json()) as { jobs: unknown[] }).jobs).toEqual([])
    expect(total_jobs()).toBe(antes)
  })
})
