// episodio-concluido-e-continuacao 1.8 · Replanejar os próximos episódios (job `replanejar_plano`).
// Servidor real com Ollama fake em HTTP (grava os corpos recebidos).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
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
  resposta_fake = novos(4)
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
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-replano-'))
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
    body: JSON.stringify({ titulo: 'Projeto Replano', num_cenas: 6, canal_id: await canal_padrao(base, { 'X-Gangoy-Token': TOKEN }), formato_id: 'pronto:ficcao' }),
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

function novos(n: number): unknown {
  return { ok: true, episodios: Array.from({ length: n }, (_, i) => ({ titulo: `Novo ${i + 1}`, resumo: `Resumo novo ${i + 1}`, momentos: [`n${i + 1}a`, `n${i + 1}b`] })) }
}

// 3 episódios sem documento, plano aprovado, o 1 com cenas; `concluido` marca o 1 como concluído com memória.
function preparar(concluido = true): void {
  for (let i = 1; i <= 3; i++) {
    inst.banco.prepare('INSERT INTO episodios (projeto_id, numero, titulo, resumo, blocos) VALUES (?, ?, ?, ?, ?)').run(id, i, `Ep ${i}`, `Resumo ${i}`, JSON.stringify([`m${i}a`, `m${i}b`]))
  }
  inst.banco.prepare('UPDATE projetos SET enredo = ?, descricao = ?, plano_aprovado_em = ? WHERE id = ?').run('Enredo geral da ilha', 'Ideia: uma ilha misteriosa', 5, id)
  inst.banco
    .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, texto_fala, falante, duracao_s, seed, criado_em, episodio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(randomUUID(), id, 1, 'Cena 1', 'visual', 'fala', 'narrador', 4, 1, 1, 1)
  if (concluido) inst.banco.prepare('UPDATE episodios SET concluido_em = 9, memoria = ? WHERE projeto_id = ? AND numero = 1').run('Memória do episódio um: Lia chegou.', id)
}

const tabela = () => inst.banco.prepare('SELECT numero, titulo, blocos, concluido_em, memoria FROM episodios WHERE projeto_id = ? ORDER BY numero').all(id) as unknown as Array<{ numero: number; titulo: string; blocos: string; concluido_em: number | null; memoria: string | null }>
const jobs_replano = () => inst.banco.prepare("SELECT id FROM jobs WHERE nome = 'replanejar_plano'").all()

async function replanejar(corpo?: unknown): Promise<Response> {
  return req('POST', `/api/projetos/${id}/plano/replanejar`, corpo ?? {})
}

describe('episodio-concluido-e-continuacao 1.8 — replanejar', () => {
  it('novela com mais episódios: o 1 fica, 2 a 5 são novos e a aprovação continua', async () => {
    preparar()
    const res = await replanejar()
    expect(res.status).toBe(202)
    const job = ((await res.json()) as { jobs: Array<{ id: string; referencia: string }> }).jobs[0]
    expect(job.referencia).toBe(`enredo:${id}:replanejar`)
    expect((await inst.executor.aguardar(job.id)).status).toBe('concluido')
    const t = tabela()
    expect(t.map((l) => l.numero)).toEqual([1, 2, 3, 4, 5])
    expect(t[0]).toMatchObject({ titulo: 'Ep 1', concluido_em: 9, memoria: 'Memória do episódio um: Lia chegou.' })
    expect(t.slice(1).map((l) => l.titulo)).toEqual(['Novo 1', 'Novo 2', 'Novo 3', 'Novo 4'])
    expect(t[1].blocos).toBe(JSON.stringify(['n1a', 'n1b']))
    expect((inst.banco.prepare('SELECT COUNT(*) AS n FROM cenas WHERE projeto_id = ? AND episodio = 1').get(id) as { n: number }).n).toBe(1)
    expect((inst.banco.prepare('SELECT plano_aprovado_em AS p FROM projetos WHERE id = ?').get(id) as { p: number }).p).toBe(5)
  })

  it('instrução e memória no prompt', async () => {
    preparar()
    const res = await replanejar({ instrucao: '  a Lia deve ir embora da ilha ' })
    const job = ((await res.json()) as { jobs: Array<{ id: string }> }).jobs[0]
    await inst.executor.aguardar(job.id)
    expect(recebidos).toHaveLength(1)
    expect(recebidos[0]).toContain('a Lia deve ir embora da ilha')
    // A instrução vem depois da regra genérica de quantidade e com prioridade sobre ela.
    expect(recebidos[0]).toContain('tem prioridade sobre as regras acima')
    expect(recebidos[0].indexOf('a Lia deve ir embora')).toBeGreaterThan(recebidos[0].indexOf('Escreva o novo plano'))
    expect(recebidos[0]).toContain('Memória do episódio um: Lia chegou.')
    expect(recebidos[0]).toContain('Enredo geral da ilha')
    expect(recebidos[0]).toContain('Ep 2')
  })

  it('projeto com documento: 409 e nenhum job', async () => {
    preparar()
    inst.banco.prepare('UPDATE episodios SET texto_fonte = ? WHERE projeto_id = ?').run('texto', id)
    expect((await replanejar()).status).toBe(409)
    expect(jobs_replano()).toHaveLength(0)
  })

  it('episódio gerado e não concluído: 409 com o número; sem aprovação, sem cenas e instrução longa também', async () => {
    preparar(false)
    const res = await replanejar()
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toContain('Conclua o episódio 1 antes de replanejar.')
    inst.banco.prepare('UPDATE episodios SET concluido_em = 9 WHERE projeto_id = ? AND numero = 1').run(id)
    expect((await replanejar({ instrucao: 'x'.repeat(1001) })).status).toBe(400)
    inst.banco.prepare('UPDATE projetos SET plano_aprovado_em = NULL WHERE id = ?').run(id)
    expect((await replanejar()).status).toBe(409)
    inst.banco.prepare('UPDATE projetos SET plano_aprovado_em = 5 WHERE id = ?').run(id)
    inst.banco.prepare('DELETE FROM cenas WHERE projeto_id = ?').run(id)
    expect((await replanejar()).status).toBe(409)
    expect((await req('POST', '/api/projetos/nao-existe/plano/replanejar', {})).status).toBe(404)
    expect(jobs_replano()).toHaveLength(0)
    expect(recebidos).toHaveLength(0)
  })

  it('limite: com k = 1 e 25 itens do modelo, o plano é cortado em 19 (20 − k)', async () => {
    preparar()
    resposta_fake = novos(25)
    const job = ((await (await replanejar()).json()) as { jobs: Array<{ id: string }> }).jobs[0]
    expect((await inst.executor.aguardar(job.id)).status).toBe('concluido')
    const t = tabela()
    expect(t).toHaveLength(20)
    expect(t.at(-1)?.titulo).toBe('Novo 19')
  })
})

describe('modelo-padrao 2.4 — o replano usa o modelo do sistema', () => {
  it('o pedido leva o modelo do sistema, não o do projeto', async () => {
    preparar()
    definir_config(inst.banco, 'ollama_modelo', 'modelo-do-sistema')
    const job = ((await (await replanejar()).json()) as { jobs: Array<{ id: string }> }).jobs[0]
    expect((await inst.executor.aguardar(job.id)).status).toBe('concluido')
    expect((JSON.parse(recebidos[0]) as { model: string }).model).toBe('modelo-do-sistema')
  })

  it('sem modelo gravado: o job termina em erro com a sugestão e nenhum pedido sai', async () => {
    preparar()
    definir_config(inst.banco, 'ollama_modelo', '')
    const job = ((await (await replanejar()).json()) as { jobs: Array<{ id: string }> }).jobs[0]
    const final = await inst.executor.aguardar(job.id)
    expect(final.status).toBe('erro')
    expect(final).toMatchObject({ mensagem: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA })
    expect(recebidos).toHaveLength(0)
  })
})
