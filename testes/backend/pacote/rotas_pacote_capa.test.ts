// pacote-publicacao · 4.4 (D7) · `POST .../pacote/capa` e o estado `capa` do GET (spec pacote-episodio: "Pedido da capa"
// e "Capa desatualizada"). Os jobs usam ComfyUI e render falsos.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pasta_episodio } from '../../../backend/nucleo/caminhos'
import { criar_manipulador_compor_capa } from '../../../backend/pacote/job_capa'
import { semente_capa } from '../../../backend/pacote/capa_pacote'
import type { ManipuladorJob } from '../../../backend/fila/ciclo_job'
import type { RespostaPacote } from '../../../compartilhado/contratos/pacote'
import { aguardar_jobs } from '../../apoio/aguardar_jobs'
import { canal_semente } from '../../apoio/canal_semente'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'
import { criar_ambiente, type Ambiente } from '../../apoio/projeto_com_narracao'

let amb: Ambiente
let renders: Array<Record<string, unknown>> = []
const render_falso: ManipuladorJob = async ({ parametros }) => { renders.push(parametros as Record<string, unknown>) }

beforeEach(async () => {
  renders = []
  amb = await criar_ambiente({
    manipuladores: {
      render_capa: render_falso,
      compor_capa: criar_manipulador_compor_capa({
        banco: { prepare: (sql: string) => amb.inst.banco.prepare(sql) } as never,
        renderizar: async (o) => { writeFileSync(o.saida, 'jpeg') },
      }),
    },
  })
  const b = amb.inst.banco
  b.prepare("INSERT INTO projetos (id, titulo, alias, criado_em, atualizado_em, canal_id, formato, enredo, plano_aprovado_em) VALUES ('p1', 'S', 'serie', 1, 1, ?, ?, 'Enredo', 5)").run(canal_semente(b), formato_json_padrao_teste())
  b.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p1', 1, 'E1', 'R1'), ('p1', 2, 'E2', 'R2')").run()
})
afterEach(async () => { await amb.parar() })

const url = '/api/projetos/p1/episodios'
const pedir = (metodo: string, caminho: string, corpo?: unknown) =>
  fetch(`${amb.base}${caminho}`, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) })
const preencher = (n = 1, extra: Record<string, unknown> = {}) =>
  pedir('PUT', `${url}/${n}/pacote`, { capa_prompt: 'a dry river', capa_texto: 'O RIO SUMIU', ...extra })
const pasta = (n = 1) => pasta_episodio(amb.workspace, 'serie', n)
const com_fundo = (n = 1) => { mkdirSync(pasta(n), { recursive: true }); writeFileSync(path.join(pasta(n), 'capa_fundo.png'), 'png') }
const capa_do_get = async (n = 1) => ((await (await pedir('GET', `${url}/${n}/pacote`)).json()) as RespostaPacote).capa
const pedir_capa = (corpo: unknown, n = 1) => pedir('POST', `${url}/${n}/pacote/capa`, corpo)

describe('POST .../pacote/capa', () => {
  it('modo imagem: 202, job render_capa com os dados do pacote, do visual e da marca', async () => {
    await preencher()
    const r = await pedir_capa({ modo: 'imagem' })
    expect(r.status).toBe(202)
    const { jobs } = (await r.json()) as { jobs: Array<{ id: string }> }
    await aguardar_jobs(amb.inst, jobs)
    expect(renders).toHaveLength(1)
    expect(renders[0]).toMatchObject({ alias: 'serie', numero: 1, workspace: amb.workspace, capa_prompt: 'a dry river', capa_texto: 'O RIO SUMIU', variacao: 0 })
    expect(renders[0].marca).toMatchObject({ cor_principal: expect.any(String) })
  })

  it('nova_versao soma 1 em capa_variacao e muda a semente', async () => {
    await preencher()
    const r1 = await pedir_capa({ modo: 'imagem', nova_versao: true })
    await aguardar_jobs(amb.inst, ((await r1.json()) as { jobs: Array<{ id: string }> }).jobs)
    const r2 = await pedir_capa({ modo: 'imagem', nova_versao: true })
    await aguardar_jobs(amb.inst, ((await r2.json()) as { jobs: Array<{ id: string }> }).jobs)
    expect(renders.map((p) => p.variacao)).toEqual([1, 2])
    expect(semente_capa('p1', 1, 1)).not.toBe(semente_capa('p1', 1, 2))
    expect(((await (await pedir('GET', `${url}/1/pacote`)).json()) as RespostaPacote).pacote?.capa_variacao).toBe(2)
  })

  it('modo texto sem fundo: 409 em pt-BR e nenhum job', async () => {
    await preencher()
    const r = await pedir_capa({ modo: 'texto' })
    expect(r.status).toBe(409)
    expect(((await r.json()) as { erro: string }).erro).toMatch(/fundo|imagem/i)
    expect(amb.inst.banco.prepare("SELECT COUNT(*) AS n FROM jobs WHERE nome IN ('render_capa','compor_capa')").get()).toEqual({ n: 0 })
  })

  it('sem prompt ou sem texto da capa: 409', async () => {
    await pedir('PUT', `${url}/1/pacote`, { capa_texto: 'X' })
    expect((await pedir_capa({ modo: 'imagem' })).status).toBe(409)
    await pedir('PUT', `${url}/1/pacote`, { capa_prompt: 'p', capa_texto: '' })
    expect((await pedir_capa({ modo: 'imagem' })).status).toBe(409)
  })

  it('job de capa ativo para o mesmo episódio: 409', async () => {
    await preencher()
    amb.inst.banco.prepare("INSERT INTO jobs (id, nome, status, prioridade, parametros, criado_em, referencia) VALUES ('x', 'render_capa', 'pendente', 'interativo', '{}', 1, 'capa:p1:ep_1')").run()
    expect((await pedir_capa({ modo: 'imagem' })).status).toBe(409)
  })

  it('400 em modo inválido e 404 em episódio inexistente', async () => {
    await preencher()
    expect((await pedir_capa({ modo: 'outro' })).status).toBe(400)
    expect((await pedir_capa({ modo: 'imagem' }, 9)).status).toBe(404)
  })

  it('modo texto com fundo: 202 e o GET passa a trazer capa existente e em dia', async () => {
    await preencher()
    com_fundo()
    const r = await pedir_capa({ modo: 'texto' })
    expect(r.status).toBe(202)
    await aguardar_jobs(amb.inst, ((await r.json()) as { jobs: Array<{ id: string }> }).jobs)
    expect(await capa_do_get()).toEqual({ existe: true, desatualizada: false })
  })
})

describe('GET .../pacote: capa', () => {
  it('traz a pasta do episódio (para "Abrir pasta"), mesmo sem capa nem vídeo final', async () => {
    await preencher()
    const r = (await (await pedir('GET', `${url}/1/pacote`)).json()) as RespostaPacote
    expect(r.pasta).toMatch(/[\\/]episodio_1$/)
  })

  it('sem arquivo: existe falso e desatualizada falsa', async () => {
    await preencher()
    expect(await capa_do_get()).toEqual({ existe: false, desatualizada: false })
  })

  it('texto editado depois da composição: desatualizada; recompor deixa em dia', async () => {
    await preencher()
    com_fundo()
    const r = await pedir_capa({ modo: 'texto' })
    await aguardar_jobs(amb.inst, ((await r.json()) as { jobs: Array<{ id: string }> }).jobs)
    await pedir('PUT', `${url}/1/pacote`, { capa_texto: 'OUTRO TEXTO' })
    expect(await capa_do_get()).toEqual({ existe: true, desatualizada: true })
    const r2 = await pedir_capa({ modo: 'texto' })
    await aguardar_jobs(amb.inst, ((await r2.json()) as { jobs: Array<{ id: string }> }).jobs)
    expect(await capa_do_get()).toEqual({ existe: true, desatualizada: false })
  })

  it('cor de destaque do canal mudou depois da composição: desatualizada', async () => {
    await preencher()
    com_fundo()
    const r = await pedir_capa({ modo: 'texto' })
    await aguardar_jobs(amb.inst, ((await r.json()) as { jobs: Array<{ id: string }> }).jobs)
    const canal = amb.inst.banco.prepare('SELECT canal_id FROM projetos WHERE id = ?').get('p1') as { canal_id: string }
    amb.inst.banco.prepare("UPDATE canais SET marca = '{\"cor_destaque\":\"#123456\"}' WHERE id = ?").run(canal.canal_id)
    expect(await capa_do_get()).toEqual({ existe: true, desatualizada: true })
  })
})
