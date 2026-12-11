// Exclusão de projeto: o DELETE apaga também a pasta `projetos/<alias>` do workspace.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { definir_config } from '../../../backend/nucleo/banco'
import { CHAVE_CAMINHO } from '../../../backend/sistema/workspace'
import { canal_padrao } from '../../apoio/canal_padrao'
import { atualizar_progresso, criar_job } from '../../../backend/fila/fila_jobs'
import type { ManipuladorJob } from '../../../backend/fila/ciclo_job'
import type { RespostaApagarSerie, ResumoExclusaoSerie } from '../../../compartilhado/contratos'

const TOKEN = 'token-de-teste'
let dir: string
let workspace: string
let inst: InstanciaServidor
let base: string
// apagar-serie · 1.4 · Manipulador de `render_imagem` controlado pelo teste.
let manipulador_render: ManipuladorJob = async () => {}
const proximo_ciclo = (): Promise<void> => new Promise((r) => setImmediate(r))

beforeEach(async () => {
  manipulador_render = async () => {}
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-excluir-'))
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace)
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    seguranca: { token: TOKEN, origens: [] },
    manipuladores: { render_imagem: (ctx) => manipulador_render(ctx) },
    espera_apagar_serie_ms: 60,
  })
  definir_config(inst.banco, CHAVE_CAMINHO, workspace)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

async function criar(titulo: string): Promise<{ id: string; alias: string }> {
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Gangoy-Token': TOKEN },
    body: JSON.stringify({ titulo, num_cenas: 2, canal_id: await canal_padrao(base, { 'X-Gangoy-Token': TOKEN }), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status).toBe(201)
  return ((await res.json()) as { projeto: { id: string; alias: string } }).projeto
}

const excluir = (id: string): Promise<Response> =>
  fetch(`${base}/api/projetos/${id}`, { method: 'DELETE', headers: { 'X-Gangoy-Token': TOKEN } })

describe('DELETE /api/projetos/:id', () => {
  it('apaga a pasta do projeto e mantém a dos outros', async () => {
    const a = await criar('Projeto A')
    const b = await criar('Projeto B')
    const pasta_a = path.join(workspace, 'projetos', a.alias)
    const pasta_b = path.join(workspace, 'projetos', b.alias)
    mkdirSync(path.join(pasta_a, 'cena_1'), { recursive: true })
    writeFileSync(path.join(pasta_a, 'cena_1', 'imagem.png'), 'x')
    mkdirSync(pasta_b, { recursive: true })

    expect((await excluir(a.id)).status).toBe(200)
    expect(existsSync(pasta_a)).toBe(false)
    expect(existsSync(pasta_b)).toBe(true)
  })

  it('sem pasta no disco: exclui do banco e responde 200', async () => {
    const a = await criar('Projeto sem pasta')
    expect((await excluir(a.id)).status).toBe(200)
    expect((await excluir(a.id)).status).toBe(404)
  })

  it('apaga as páginas e os episódios do projeto e mantém os de outro', async () => {
    const a = await criar('Projeto com páginas')
    const b = await criar('Projeto vizinho')
    for (const p of [a, b]) {
      inst.banco.prepare("INSERT INTO documento_paginas (projeto_id, numero, rotulo, texto) VALUES (?, 1, NULL, 'texto')").run(p.id)
      inst.banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES (?, 1, 't', 'r')").run(p.id)
    }
    const contar = (tabela: string, id: string): number =>
      (inst.banco.prepare(`SELECT COUNT(*) AS n FROM ${tabela} WHERE projeto_id = ?`).get(id) as { n: number }).n

    expect((await excluir(a.id)).status).toBe(200)
    expect(contar('documento_paginas', a.id)).toBe(0)
    expect(contar('episodios', a.id)).toBe(0)
    expect(contar('documento_paginas', b.id)).toBe(1)
    expect(contar('episodios', b.id)).toBe(1)
  })

  it('cascata: apaga cena, personagem, episódio, página, linha do tempo e job do projeto', async () => {
    const a = await criar('Projeto em cascata')
    const b = await criar('Projeto preservado')
    const job_sem_projeto = criar_job(inst.banco, { nome: 'sistema' })
    const jobs: Record<string, string> = {}
    for (const p of [a, b]) {
      inst.banco.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES (?, ?, 1, 'd', 's', 1)").run(`cena-${p.id}`, p.id)
      inst.banco.prepare("INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, criado_em) VALUES (?, ?, 'n', 'd', 's', 1)").run(`pers-${p.id}`, p.id)
      inst.banco.prepare("INSERT INTO documento_paginas (projeto_id, numero, rotulo, texto) VALUES (?, 1, NULL, 'texto')").run(p.id)
      inst.banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES (?, 1, 't', 'r')").run(p.id)
      inst.banco.prepare("INSERT INTO linhas_do_tempo (projeto_id, episodio, versao, conteudo, ajustes, assinaturas, criada_em, atualizada_em) VALUES (?, 1, 1, '{}', '{}', '{}', 1, 1)").run(p.id)
      jobs[p.id] = criar_job(inst.banco, { nome: 'render_imagem', projeto_id: p.id }).id
    }
    const contar = (tabela: string, id: string): number =>
      (inst.banco.prepare(`SELECT COUNT(*) AS n FROM ${tabela} WHERE projeto_id = ?`).get(id) as { n: number }).n
    const tabelas = ['cenas', 'personagens', 'documento_paginas', 'episodios', 'linhas_do_tempo', 'jobs']

    expect((await excluir(a.id)).status).toBe(200)
    for (const t of tabelas) {
      expect(contar(t, a.id), t).toBe(0)
      expect(contar(t, b.id), t).toBe(1)
    }
    // o job sem projeto continua na fila
    expect(inst.banco.prepare('SELECT COUNT(*) AS n FROM jobs WHERE id = ?').get(job_sem_projeto.id)).toEqual({ n: 1 })
    // atualizar o progresso de um job já apagado não lança
    expect(() => atualizar_progresso(inst.banco, jobs[a.id], 50)).not.toThrow()
    expect(atualizar_progresso(inst.banco, jobs[a.id], 50)).toBeNull()
  })
})

describe('DELETE /api/projetos/:id: jobs e vozes (apagar-serie)', () => {
  const inserir_voz = (id: string, nome: string, projeto_id: string | null): void => {
    inst.banco.prepare("INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, criada_em, projeto_id) VALUES (?, ?, 'desenhada', 'voz', 1, 1, ?)").run(id, nome, projeto_id)
  }

  it('responde com jobs_cancelados e vozes_sem_dono, e a voz continua sem dono', async () => {
    const a = await criar('Série com job')
    inserir_voz('v1', 'Voz da série', a.id)
    manipulador_render = ({ signal }) => new Promise<void>((_, rejeitar) => signal.addEventListener('abort', () => rejeitar(new Error('abortado'))))
    inst.executor.enfileirar({ nome: 'render_imagem', projeto_id: a.id })
    inst.executor.enfileirar({ nome: 'render_imagem', projeto_id: a.id })
    await proximo_ciclo()

    const res = await excluir(a.id)
    expect(res.status).toBe(200)
    expect((await res.json()) as RespostaApagarSerie).toEqual({ ok: true, jobs_cancelados: 2, vozes_sem_dono: ['Voz da série'] })
    expect(inst.banco.prepare("SELECT projeto_id FROM vozes_locais WHERE id = 'v1'").get()).toEqual({ projeto_id: null })
  })

  it('job que não para: 409 e a série continua', async () => {
    const a = await criar('Série com job preso')
    let liberar!: () => void
    const preso = new Promise<void>((r) => { liberar = r })
    manipulador_render = () => preso
    const job = inst.executor.enfileirar({ nome: 'render_imagem', projeto_id: a.id })
    await proximo_ciclo()

    const res = await excluir(a.id)
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toMatch(/job/i)
    expect(inst.banco.prepare('SELECT COUNT(*) AS n FROM projetos WHERE id = ?').get(a.id)).toEqual({ n: 1 })
    liberar()
    await inst.executor.aguardar(job.id)
  })
})

describe('GET /api/projetos/:id/exclusao', () => {
  const resumo = (id: string): Promise<Response> => fetch(`${base}/api/projetos/${id}/exclusao`, { headers: { 'X-Gangoy-Token': TOKEN } })

  it('resume episódios, áudios, vozes sem dono e jobs ativos sem mudar nada', async () => {
    const a = await criar('Série para resumir')
    for (const n of [1, 2, 3]) inst.banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES (?, ?, 't', 'r')").run(a.id, n)
    inst.banco.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, voz_audio) VALUES ('c1', ?, 1, 'd', 's', 1, 'a.wav'), ('c2', ?, 2, 'd', 's', 1, 'b.wav'), ('c3', ?, 3, 'd', 's', 1, NULL)").run(a.id, a.id, a.id)
    inst.banco.prepare("INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, criada_em, projeto_id) VALUES ('v1', 'Voz X', 'desenhada', 'v', 1, 1, ?)").run(a.id)
    const job = criar_job(inst.banco, { nome: 'render_imagem', projeto_id: a.id })

    const res = await resumo(a.id)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as ResumoExclusaoSerie
    expect(corpo).toMatchObject({ titulo: 'Série para resumir', episodios: 3, audios: 2, vozes_sem_dono: ['Voz X'], jobs_ativos: 1 })
    expect(typeof corpo.canal_id).toBe('string')
    expect(inst.banco.prepare('SELECT status FROM jobs WHERE id = ?').get(job.id)).toEqual({ status: 'pendente' })
    expect(inst.banco.prepare("SELECT projeto_id FROM vozes_locais WHERE id = 'v1'").get()).toEqual({ projeto_id: a.id })
  })

  it('série inexistente: 404', async () => {
    expect((await resumo('nao-existe')).status).toBe(404)
  })
})
