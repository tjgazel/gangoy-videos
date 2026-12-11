// episodio-concluido-e-continuacao 1.5 · Memória do episódio: job `memoria_episodio` e PATCH da memória.
// Servidor real com Ollama fake em HTTP (grava os corpos recebidos).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { randomUUID } from 'node:crypto'
import { definir_config } from '../../../backend/nucleo/banco'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'
import { definir_modelo_de_teste } from '../../apoio/auxiliar_enredo'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { pasta_cena, pasta_projeto } from '../../../backend/nucleo/caminhos'
import { montar_prompt_memoria, texto_das_cenas } from '../../../backend/roteiro/memoria_episodio'
import { canal_padrao } from '../../apoio/canal_padrao'

const TOKEN = 'token-de-teste'
let ollama: Server
let dir: string
let workspace: string
let alias: string
let inst: InstanciaServidor
let base: string
let id: string
let recebidos: string[]
let resposta_fake: unknown

beforeEach(async () => {
  recebidos = []
  resposta_fake = { ok: true, memoria: 'O que aconteceu: X. Como ficaram os personagens: Y. O que ficou em aberto: Z.' }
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
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-memoria-'))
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
    body: JSON.stringify({ titulo: 'Projeto Memória', num_cenas: 6, canal_id: await canal_padrao(base, { 'X-Gangoy-Token': TOKEN }), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status).toBe(201)
  id = ((await res.json()) as { projeto: { id: string } }).projeto.id
  alias = (inst.banco.prepare('SELECT alias FROM projetos WHERE id = ?').get(id) as { alias: string }).alias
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

function preparar(cenas: Array<{ falante: string; fala: string | null; descricao: string }>): void {
  // Dois episódios no plano: o vídeo final do episódio 1 é `video_final_ep1.mp4` só com mais de um.
  inst.banco.prepare('INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES (?, 1, ?, ?)').run(id, 'A chegada', 'Lia chega à ilha.')
  inst.banco.prepare('INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES (?, 2, ?, ?)').run(id, 'A partida', 'Lia parte.')
  cenas.forEach((c, i) => {
    inst.banco
      .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, texto_fala, falante, duracao_s, seed, criado_em, episodio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), id, i + 1, c.descricao, 'visual', c.fala, c.falante, 4, 1, 1, 1)
  })
  const dir_cena = pasta_cena(workspace, alias, 1)
  mkdirSync(dir_cena, { recursive: true })
  const audio = path.join(dir_cena, 'audio.wav')
  writeFileSync(audio, 'x')
  utimesSync(audio, 1000, 1000)
  const final = path.join(pasta_projeto(workspace, alias), 'video_final_ep1.mp4')
  writeFileSync(final, 'mp4-falso')
  utimesSync(final, 2000, 2000)
}

async function concluir(): Promise<string> {
  const res = await req('POST', `/api/projetos/${id}/episodios/1/concluir`)
  expect(res.status).toBe(202)
  return ((await res.json()) as { jobs: Array<{ id: string }> }).jobs[0].id
}

const memoria_gravada = (): string | null =>
  (inst.banco.prepare('SELECT memoria FROM episodios WHERE projeto_id = ? AND numero = 1').get(id) as { memoria: string | null }).memoria

describe('episodio-concluido-e-continuacao 1.5 — memória do episódio', () => {
  it('concluir: o job conclui, grava a memória e o prompt leva as falas do episódio', async () => {
    preparar([
      { falante: 'narrador', fala: 'A maré subia na praia.', descricao: 'Praia ao amanhecer' },
      { falante: 'Lia', fala: 'Ninguém me esperava aqui.', descricao: 'Lia olha o farol' },
      { falante: 'narrador', fala: null, descricao: 'Cena muda do farol' },
    ])
    const job = await concluir()
    expect((await inst.executor.aguardar(job)).status).toBe('concluido')
    expect(memoria_gravada()).toContain('O que aconteceu')
    expect(recebidos).toHaveLength(1)
    const corpo = recebidos[0]
    expect(corpo).toContain('A maré subia na praia.')
    expect(corpo).toContain('Lia: Ninguém me esperava aqui. — Lia olha o farol')
    expect(corpo).toContain('Cena muda do farol')
    expect(corpo).toContain('O que ficou em aberto')
    const itens = ((await (await req('GET', `/api/projetos/${id}/episodios`)).json()) as { episodios: Array<{ memoria: string | null }> }).episodios
    expect(itens[0].memoria).toContain('O que aconteceu')
  })

  it('memória acima de 2.000 caracteres é cortada em 2.000, sem falhar', async () => {
    preparar([{ falante: 'narrador', fala: 'Fala.', descricao: 'Cena' }])
    resposta_fake = { ok: true, memoria: 'a'.repeat(2500) }
    expect((await inst.executor.aguardar(await concluir())).status).toBe('concluido')
    expect(memoria_gravada()).toHaveLength(2000)
  })

  it('resposta inválida duas vezes: job falha e a memória fica vazia', async () => {
    preparar([{ falante: 'narrador', fala: 'Fala.', descricao: 'Cena' }])
    resposta_fake = { ok: true, memoria: '' }
    expect((await inst.executor.aguardar(await concluir())).status).toBe('erro')
    expect(recebidos).toHaveLength(2)
    expect(memoria_gravada()).toBeNull()
  })

  it('PATCH grava (com trim), vazio vira null, 2.001 → 400, chave desconhecida → 400, inexistente → 404', async () => {
    preparar([{ falante: 'narrador', fala: 'Fala.', descricao: 'Cena' }])
    const ok = await req('PATCH', `/api/projetos/${id}/episodios/1`, { memoria: '  Minha memória.  ' })
    expect(ok.status).toBe(200)
    const { episodio } = (await ok.json()) as { episodio: { numero: number; memoria: string | null } }
    expect(episodio.numero).toBe(1)
    expect(episodio.memoria).toBe('Minha memória.')
    expect(memoria_gravada()).toBe('Minha memória.')

    expect((await req('PATCH', `/api/projetos/${id}/episodios/1`, { memoria: 'a'.repeat(2000) })).status).toBe(200)
    expect((await req('PATCH', `/api/projetos/${id}/episodios/1`, { memoria: 'a'.repeat(2001) })).status).toBe(400)
    expect(memoria_gravada()).toHaveLength(2000)
    expect((await req('PATCH', `/api/projetos/${id}/episodios/1`, { memoria: 'x', outra: 1 })).status).toBe(400)
    expect((await req('PATCH', `/api/projetos/${id}/episodios/1`, {})).status).toBe(400)
    expect((await req('PATCH', `/api/projetos/${id}/episodios/9`, { memoria: 'x' })).status).toBe(404)

    const vazio = await req('PATCH', `/api/projetos/${id}/episodios/1`, { memoria: '   ' })
    expect(vazio.status).toBe(200)
    expect(((await vazio.json()) as { episodio: { memoria: string | null } }).episodio.memoria).toBeNull()
    expect(memoria_gravada()).toBeNull()
  })
})

describe('episodio-concluido-e-continuacao 1.5 — prompt e corte de cenas', () => {
  it('cenas viram "falante: fala — descrição" ou só a descrição', () => {
    const t = texto_das_cenas([
      { falante: 'Lia', texto_fala: 'Oi.', descricao: 'Lia acena' },
      { falante: 'narrador', texto_fala: null, descricao: 'Vento' },
    ])
    expect(t).toBe('Lia: Oi. — Lia acena\nVento')
  })

  it('acima de 12.000 caracteres mantém começo e fim com "[…]" no meio', () => {
    const cenas = Array.from({ length: 400 }, (_, i) => ({ falante: 'narrador', texto_fala: `fala número ${i} ${'x'.repeat(30)}`, descricao: 'd' }))
    const t = texto_das_cenas(cenas)
    expect(t.length).toBeLessThanOrEqual(12000)
    expect(t).toContain('[…]')
    expect(t.startsWith('narrador: fala número 0 ')).toBe(true)
    expect(t).toContain('fala número 399 ')
    const p = montar_prompt_memoria({
      projeto: { titulo: 'P' }, episodio: { numero: 2, titulo: 'T', resumo: 'R' }, memorias_anteriores: 'Episódio 1: antes', cenas,
    })
    expect(p).toContain('Episódio 1: antes')
    expect(p).toContain('[…]')
  })
})

describe('modelo-padrao 2.4 — a memória usa o modelo do sistema', () => {
  const modelo_pedido = (): string => (JSON.parse(recebidos[0]) as { model: string }).model

  it('o pedido leva o modelo do sistema, não o do projeto', async () => {
    preparar([{ falante: 'narrador', fala: 'Fala.', descricao: 'Cena' }])
    definir_config(inst.banco, 'ollama_modelo', 'modelo-do-sistema')
    expect((await inst.executor.aguardar(await concluir())).status).toBe('concluido')
    expect(modelo_pedido()).toBe('modelo-do-sistema')
  })

  it('sem modelo gravado: o job termina em erro com a sugestão e nenhum pedido sai', async () => {
    preparar([{ falante: 'narrador', fala: 'Fala.', descricao: 'Cena' }])
    definir_config(inst.banco, 'ollama_modelo', '')
    const job = await inst.executor.aguardar(await concluir())
    expect(job.status).toBe('erro')
    expect(job).toMatchObject({ mensagem: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA })
    expect(recebidos).toHaveLength(0)
  })
})
