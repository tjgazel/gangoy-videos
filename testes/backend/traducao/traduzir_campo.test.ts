// Tarefa 1.7 · POST /api/projetos/:id/traduzir e job `traduzir_campo`.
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
let resposta_fake: unknown

beforeEach(async () => {
  recebidos = []
  resposta_fake = { ok: true, texto: 'girl running on the beach' }
  ollama = http.createServer((req, res) => {
    let body = ''
    req.on('data', (c: string) => { body += c })
    req.on('end', () => {
      recebidos.push(body)
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ message: { role: 'assistant', content: JSON.stringify(resposta_fake) } }))
    })
  })
  await new Promise<void>((r) => ollama.listen(0, '127.0.0.1', r))
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-traduzir-'))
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

function inserir_cena(ordem: number, pt: string | null, en: string | null): void {
  inst.banco
    .prepare('INSERT INTO cenas (projeto_id, ordem, descricao, prompt_visual_pt, prompt_visual, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, ordem, 'd', pt, en, 's', 1)
}

function total_jobs(): number {
  return (inst.banco.prepare('SELECT COUNT(*) AS n FROM jobs').get() as { n: number }).n
}

describe('POST /api/projetos/:id/traduzir', () => {
  it('Português para inglês: grava o inglês e deixa o par em dia', async () => {
    inserir_cena(3, 'menina correndo na praia', null)
    const r = await req('POST', `/api/projetos/${id}/traduzir`, { alvo: 'cena', chave: 3, campo: 'visual', direcao: 'pt_en' })
    expect(r.status).toBe(202)
    const { jobs } = (await r.json()) as { jobs: Array<{ id: string; referencia: string }> }
    expect(jobs[0].referencia).toBe(`traducao:${id}:cena:3:visual`)
    expect((await inst.executor.aguardar(jobs[0].id)).status).toBe('concluido')
    const cena = listar_cenas(inst.banco, id).find((c) => c.ordem === 3)!
    expect(cena.prompt_visual).toBe('girl running on the beach')
    expect(cena.prompt_visual_pt).toBe('menina correndo na praia')
    expect(cena.traducao_desatualizada.visual).toBe(false)
    expect(recebidos).toHaveLength(1)
  })

  it('Inglês para português: só a descrição em português muda', async () => {
    resposta_fake = { ok: true, texto: 'menina de cabelo vermelho' }
    const lia = criar_personagem(inst.banco, id, { nome: 'Lia', descricao_visual: 'antiga' } as never)
    inst.banco.prepare('UPDATE personagens SET descricao_visual_en = ? WHERE id = ?').run('girl with red hair', lia.id)
    const r = await req('POST', `/api/projetos/${id}/traduzir`, { alvo: 'personagem', chave: lia.id, campo: 'visual', direcao: 'en_pt' })
    expect(r.status).toBe(202)
    const { jobs } = (await r.json()) as { jobs: Array<{ id: string }> }
    expect((await inst.executor.aguardar(jobs[0].id)).status).toBe('concluido')
    const p = listar_personagens(inst.banco, id).find((x) => x.id === lia.id)!
    expect(p.descricao_visual).toBe('menina de cabelo vermelho')
    expect(p.descricao_visual_en).toBe('girl with red hair')
    expect(p.traducao_desatualizada).toBe(false)
    const sinc = (inst.banco.prepare('SELECT sinc_visual FROM personagens WHERE id = ?').get(lia.id) as { sinc_visual: string }).sinc_visual
    expect(sinc).toBe(hash_par('menina de cabelo vermelho', 'girl with red hair'))
  })

  it('origem vazia: 400 e nenhum job', async () => {
    inserir_cena(1, null, 'a girl')
    const antes = total_jobs()
    const r = await req('POST', `/api/projetos/${id}/traduzir`, { alvo: 'cena', chave: 1, campo: 'visual', direcao: 'pt_en' })
    expect(r.status).toBe(400)
    expect(((await r.json()) as { erro: string }).erro).toBe('O texto de origem está vazio.')
    expect(total_jobs()).toBe(antes)
  })

  it('projeto inexistente: 404; cena e personagem inexistentes: 404', async () => {
    const corpo = { alvo: 'cena', chave: 1, campo: 'visual', direcao: 'pt_en' }
    expect((await req('POST', '/api/projetos/nao-existe/traduzir', corpo)).status).toBe(404)
    expect((await req('POST', `/api/projetos/${id}/traduzir`, corpo)).status).toBe(404)
    const r = await req('POST', `/api/projetos/${id}/traduzir`, { alvo: 'personagem', chave: 'x', campo: 'visual', direcao: 'pt_en' })
    expect(r.status).toBe(404)
  })

  it('movimento em personagem e corpo inválido: 400', async () => {
    const r = await req('POST', `/api/projetos/${id}/traduzir`, { alvo: 'personagem', chave: 'x', campo: 'movimento', direcao: 'pt_en' })
    expect(r.status).toBe(400)
    const r2 = await req('POST', `/api/projetos/${id}/traduzir`, { alvo: 'cena', chave: 1, campo: 'visual', direcao: 'pt_en', extra: 1 })
    expect(r2.status).toBe(400)
  })
})

describe('modelo-padrao 2.5 — a tradução de campo usa o modelo do sistema', () => {
  const pedir = async (): Promise<string> => {
    const r = await req('POST', `/api/projetos/${id}/traduzir`, { alvo: 'cena', chave: 3, campo: 'visual', direcao: 'pt_en' })
    return ((await r.json()) as { jobs: Array<{ id: string }> }).jobs[0].id
  }

  it('o pedido leva o modelo do sistema, não o do projeto', async () => {
    inserir_cena(3, 'menina correndo na praia', null)
    definir_config(inst.banco, 'ollama_modelo', 'modelo-do-sistema')
    expect((await inst.executor.aguardar(await pedir())).status).toBe('concluido')
    expect((JSON.parse(recebidos[0]) as { model: string }).model).toBe('modelo-do-sistema')
  })

  it('sem modelo gravado: o job termina em erro com a sugestão e nenhum pedido sai', async () => {
    inserir_cena(3, 'menina correndo na praia', null)
    definir_config(inst.banco, 'ollama_modelo', '')
    const job = await inst.executor.aguardar(await pedir())
    expect(job.status).toBe('erro')
    expect(job).toMatchObject({ mensagem: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA })
    expect(recebidos).toHaveLength(0)
  })
})
