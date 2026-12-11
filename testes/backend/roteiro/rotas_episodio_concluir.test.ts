// episodio-concluido-e-continuacao 1.3 · Concluir e reabrir episódio (spec episodios).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { pasta_cena, pasta_projeto } from '../../../backend/nucleo/caminhos'
import { canal_padrao } from '../../apoio/canal_padrao'

const TOKEN = 'token-de-teste'
let dir: string
let workspace: string
let alias: string
let inst: InstanciaServidor
let base: string
let id: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-concl-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    seguranca: { token: TOKEN, origens: [] },
  })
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
    body: JSON.stringify({ titulo: 'Projeto Concluir', num_cenas: 6, canal_id: await canal_padrao(base, { 'X-Gangoy-Token': TOKEN }), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status).toBe(201)
  id = ((await res.json()) as { projeto: { id: string } }).projeto.id
  alias = (inst.banco.prepare('SELECT alias FROM projetos WHERE id = ?').get(id) as { alias: string }).alias
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

function req(metodo: string, caminho: string): Promise<Response> {
  return fetch(`${base}${caminho}`, { method: metodo, headers: { 'X-Gangoy-Token': TOKEN } })
}

function plano(...titulos: string[]): void {
  titulos.forEach((t, i) => {
    inst.banco.prepare('INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES (?, ?, ?, ?)').run(id, i + 1, t, `Resumo ${i + 1}`)
  })
}

// Uma cena por episódio informado (ordem global = posição + 1).
function cenas(...episodios: number[]): void {
  episodios.forEach((ep, i) => {
    inst.banco
      .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, texto_fala, falante, duracao_s, seed, criado_em, episodio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), id, i + 1, `Cena ${i + 1}`, 'visual', 'fala', 'narrador', 4, 1, 1, ep)
  })
  inst.banco.prepare('UPDATE projetos SET num_cenas = ? WHERE id = ?').run(episodios.length, id)
}

// Vídeo final do episódio n: em dia (final mais novo que o áudio da cena `ordem`) ou desatualizado.
function video_final(n: number, ordem: number, em_dia: boolean): void {
  const dir_cena = pasta_cena(workspace, alias, ordem)
  mkdirSync(dir_cena, { recursive: true })
  const audio = path.join(dir_cena, 'audio.wav')
  writeFileSync(audio, 'x')
  utimesSync(audio, 1000, 1000)
  const final = path.join(pasta_projeto(workspace, alias), `video_final_ep${n}.mp4`)
  writeFileSync(final, 'mp4-falso')
  const t = em_dia ? 2000 : 500
  utimesSync(final, t, t)
  // O critério do final é a linha do tempo do episódio: desatualizado = linha gravada depois do final.
  if (!em_dia) inst.banco.prepare(`INSERT INTO linhas_do_tempo (projeto_id, episodio, versao, conteudo, ajustes, assinaturas, criada_em, atualizada_em) VALUES (?, ?, 1, '{}', '{}', '{}', ?, ?) ON CONFLICT (projeto_id, episodio) DO UPDATE SET atualizada_em = excluded.atualizada_em`).run(id, n, 1, 1_500_000)
}

interface ItemEp { numero: number; concluido: boolean; memoria: string | null }
async function listar(): Promise<ItemEp[]> {
  const res = await req('GET', `/api/projetos/${id}/episodios`)
  expect(res.status).toBe(200)
  return ((await res.json()) as { episodios: ItemEp[] }).episodios
}

function jobs_memoria(): Array<{ referencia: string; prioridade: string; parametros: string }> {
  return inst.banco.prepare("SELECT referencia, prioridade, parametros FROM jobs WHERE nome = 'memoria_episodio'").all() as Array<{ referencia: string; prioridade: string; parametros: string }>
}

const concluir = (n: number): Promise<Response> => req('POST', `/api/projetos/${id}/episodios/${n}/concluir`)
const reabrir = (n: number): Promise<Response> => req('DELETE', `/api/projetos/${id}/episodios/${n}/concluir`)

describe('episodio-concluido-e-continuacao 1.3 — Conclusão do episódio', () => {
  it('concluir com vídeo final em dia → 202, concluído e um job memoria_episodio', async () => {
    plano('Um', 'Dois')
    cenas(1, 2)
    video_final(1, 1, true)
    const res = await concluir(1)
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as { jobs: Array<{ id: string; referencia: string }> }
    expect(corpo.jobs).toHaveLength(1)
    expect(corpo.jobs[0].referencia).toBe(`memoria:${id}:ep_1`)
    expect((await listar())[0].concluido).toBe(true)
    const js = jobs_memoria()
    expect(js).toHaveLength(1)
    expect(js[0].prioridade).toBe('interativo')
    expect(JSON.parse(js[0].parametros)).toEqual({ projeto_id: id, numero: 1 })
  })

  it('já concluído → 200 sem novo job', async () => {
    plano('Um', 'Dois')
    cenas(1, 2)
    video_final(1, 1, true)
    expect((await concluir(1)).status).toBe(202)
    const res = await concluir(1)
    expect(res.status).toBe(200)
    expect(((await res.json()) as { jobs: unknown[] }).jobs).toEqual([])
    expect(jobs_memoria()).toHaveLength(1)
  })

  it('sem vídeo final → 409 e nada muda', async () => {
    plano('Um', 'Dois')
    cenas(1, 2)
    const res = await concluir(1)
    expect(res.status).toBe(409)
    expect(JSON.stringify(await res.json())).toContain('Exporte o vídeo final do episódio na Montagem antes de concluir.')
    expect((await listar())[0].concluido).toBe(false)
    expect(jobs_memoria()).toHaveLength(0)
  })

  it('vídeo final desatualizado → 409', async () => {
    plano('Um', 'Dois')
    cenas(1, 2)
    video_final(1, 1, false)
    const res = await concluir(1)
    expect(res.status).toBe(409)
    expect(JSON.stringify(await res.json())).toContain('O vídeo final está desatualizado: exporte o episódio de novo.')
    expect((await listar())[0].concluido).toBe(false)
    expect(jobs_memoria()).toHaveLength(0)
  })

  it('episódio sem cenas → 409', async () => {
    plano('Um', 'Dois')
    cenas(1)
    const res = await concluir(2)
    expect(res.status).toBe(409)
    expect((await listar())[1].concluido).toBe(false)
  })

  it('anterior não concluído → 409', async () => {
    plano('Um', 'Dois')
    cenas(1, 2)
    video_final(2, 2, true)
    const res = await concluir(2)
    expect(res.status).toBe(409)
    expect(JSON.stringify(await res.json())).toContain('episódio 1')
    expect((await listar())[1].concluido).toBe(false)
    expect(jobs_memoria()).toHaveLength(0)
  })

  it('projeto ou episódio inexistente → 404', async () => {
    plano('Um')
    cenas(1)
    expect((await req('POST', '/api/projetos/nao-existe/episodios/1/concluir')).status).toBe(404)
    expect((await concluir(9)).status).toBe(404)
    expect((await req('DELETE', '/api/projetos/nao-existe/episodios/1/concluir')).status).toBe(404)
    expect((await reabrir(9)).status).toBe(404)
  })
})

describe('episodio-concluido-e-continuacao 1.3 — Reabrir episódio', () => {
  it('com o episódio seguinte gerado → 409 e continua concluído', async () => {
    plano('Um', 'Dois')
    cenas(1, 2)
    inst.banco.prepare('UPDATE episodios SET concluido_em = ?, memoria = ? WHERE projeto_id = ? AND numero = 1').run(1234, 'Memória 1', id)
    const res = await reabrir(1)
    expect(res.status).toBe(409)
    expect(JSON.stringify(await res.json())).toContain('O episódio 2 já foi gerado; gere-o de novo a partir deste episódio para mudar este.')
    expect((await listar())[0]).toMatchObject({ concluido: true, memoria: 'Memória 1' })
  })

  it('sem o episódio seguinte gerado → 200, não concluído e memória mantida', async () => {
    plano('Um', 'Dois')
    cenas(1)
    inst.banco.prepare('UPDATE episodios SET concluido_em = ?, memoria = ? WHERE projeto_id = ? AND numero = 1').run(1234, 'Memória 1', id)
    const res = await reabrir(1)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect((await listar())[0]).toMatchObject({ concluido: false, memoria: 'Memória 1' })
  })
})
