// Tarefa 1.8 · POST /api/projetos/:id/traduzir-prompts e job `traduzir_prompts`.
// Servidor real com Ollama fake em HTTP (grava os corpos recebidos).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { listar_cenas } from '../../../backend/roteiro/enredo'
import { criar_personagem, listar_personagens } from '../../../backend/personagens/personagens'
import { hash_par } from '../../../backend/traducao/pares_traducao'
import { definir_config } from '../../../backend/nucleo/banco'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'
import { definir_modelo_de_teste } from '../../apoio/auxiliar_enredo'
import { canal_padrao } from '../../apoio/canal_padrao'

const TOKEN = 'token-de-teste'
let ollama: Server
let dir: string
let workspace: string
let inst: InstanciaServidor
let base: string
let id: string
let recebidos: string[]

beforeEach(async () => {
  recebidos = []
  ollama = http.createServer((req, res) => {
    let body = ''
    req.on('data', (c: string) => { body += c })
    req.on('end', () => {
      recebidos.push(body)
      const para_ingles = body.includes('o inglês')
      const texto = para_ingles
        ? (body.includes('praia') ? 'a beach at dawn' : 'girl with red hair')
        : 'uma praia ao amanhecer'
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ message: { role: 'assistant', content: JSON.stringify({ ok: true, texto }) } }))
    })
  })
  await new Promise<void>((r) => ollama.listen(0, '127.0.0.1', r))
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-traduzir-prompts-'))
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
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
  const put = await fetch(`${base}/api/workspace`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Gangoy-Token': TOKEN },
    body: JSON.stringify({ caminho: workspace }),
  })
  expect(put.status).toBe(200)
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Gangoy-Token': TOKEN },
    body: JSON.stringify({ titulo: 'Projeto Tradução', num_cenas: 6, canal_id: await canal_padrao(base, { 'X-Gangoy-Token': TOKEN }), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status).toBe(201)
  id = ((await res.json()) as { projeto: { id: string } }).projeto.id
})

afterEach(async () => {
  await inst?.parar()
  ollama?.closeAllConnections()
  ollama?.close()
  rmSync(dir, { recursive: true, force: true })
})

function req(metodo: string, caminho: string, corpo?: unknown): Promise<Response> {
  return fetch(`${base}${caminho}`, {
    method: metodo,
    headers: { 'X-Gangoy-Token': TOKEN, ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
  })
}

function inserir_cena(ordem: number, descricao: string, vis_pt: string | null, vis_en: string | null): void {
  inst.banco
    .prepare('INSERT INTO cenas (projeto_id, ordem, descricao, prompt_visual_pt, prompt_visual, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, ordem, descricao, vis_pt, vis_en, 's', 1)
}

describe('POST /api/projetos/:id/traduzir-prompts', () => {
  it('Projeto antigo completado: só os lados vazios, sem tocar nos preenchidos', async () => {
    const lia = criar_personagem(inst.banco, id, { nome: 'Lia', descricao_visual: 'menina de cabelo vermelho' } as never)
    inserir_cena(1, 'Uma praia ao amanhecer', null, null)
    inserir_cena(2, 'Cena pronta', 'cena pronta pt', 'ready scene')
    const antes = listar_cenas(inst.banco, id).find((c) => c.ordem === 2)!
    const r = await req('POST', `/api/projetos/${id}/traduzir-prompts`)
    expect(r.status).toBe(202)
    const { jobs } = (await r.json()) as { jobs: Array<{ id: string; referencia: string }> }
    expect(jobs[0].referencia).toBe(`traducao:${id}`)
    expect((await inst.executor.aguardar(jobs[0].id)).status).toBe('concluido')
    const p = listar_personagens(inst.banco, id).find((x) => x.id === lia.id)!
    expect(p.descricao_visual).toBe('menina de cabelo vermelho')
    expect(p.descricao_visual_en).toBe('girl with red hair')
    expect(p.traducao_desatualizada).toBe(false)
    const c1 = listar_cenas(inst.banco, id).find((c) => c.ordem === 1)!
    expect(c1.prompt_visual).toBe('a beach at dawn')
    expect(c1.prompt_visual_pt).toBe('uma praia ao amanhecer')
    expect(c1.traducao_desatualizada.visual).toBe(false)
    const sinc = (inst.banco.prepare('SELECT sinc_visual FROM cenas WHERE projeto_id = ? AND ordem = 1').get(id) as { sinc_visual: string }).sinc_visual
    expect(sinc).toBe(hash_par('uma praia ao amanhecer', 'a beach at dawn'))
    const depois = listar_cenas(inst.banco, id).find((c) => c.ordem === 2)!
    expect(depois).toEqual(antes)
    // personagem (pt_en), cena 1: descricao (pt_en) + visual (en_pt); nada para a cena 2.
    expect(recebidos).toHaveLength(3)
    expect(recebidos.some((b) => b.includes('cena pronta') || b.includes('ready scene'))).toBe(false)
  })

  it('projeto inexistente: 404', async () => {
    const antes = (inst.banco.prepare('SELECT COUNT(*) AS n FROM jobs').get() as { n: number }).n
    expect((await req('POST', '/api/projetos/nao-existe/traduzir-prompts')).status).toBe(404)
    expect((inst.banco.prepare('SELECT COUNT(*) AS n FROM jobs').get() as { n: number }).n).toBe(antes)
  })
})

describe('modelo-padrao 2.5 — a tradução em lote usa o modelo do sistema', () => {
  const pedir = async (): Promise<string> =>
    ((await (await req('POST', `/api/projetos/${id}/traduzir-prompts`)).json()) as { jobs: Array<{ id: string }> }).jobs[0].id

  it('a troca de modelo vale no job seguinte', async () => {
    inserir_cena(1, 'Uma praia', null, null)
    definir_config(inst.banco, 'ollama_modelo', 'modelo-a')
    expect((await inst.executor.aguardar(await pedir())).status).toBe('concluido')
    expect((JSON.parse(recebidos[0]) as { model: string }).model).toBe('modelo-a')
    inserir_cena(2, 'Uma floresta', null, null)
    definir_config(inst.banco, 'ollama_modelo', 'modelo-b')
    recebidos.length = 0
    expect((await inst.executor.aguardar(await pedir())).status).toBe('concluido')
    expect(recebidos.length).toBeGreaterThan(0)
    expect(new Set(recebidos.map((b) => (JSON.parse(b) as { model: string }).model))).toEqual(new Set(['modelo-b']))
  })

  it('sem modelo gravado: o job termina em erro com a sugestão e nenhum pedido sai', async () => {
    inserir_cena(1, 'Uma praia', null, null)
    definir_config(inst.banco, 'ollama_modelo', '')
    const job = await inst.executor.aguardar(await pedir())
    expect(job.status).toBe('erro')
    expect(job).toMatchObject({ mensagem: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA })
    expect(recebidos).toHaveLength(0)
  })
})
