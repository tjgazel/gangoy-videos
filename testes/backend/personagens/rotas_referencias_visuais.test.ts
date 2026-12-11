// referencias-visuais · 3.4 · Rotas da referência da ficha (spec referencias-visuais: "Candidatas de referência da
// ficha", "Recusas ao pedir candidatas", "Aprovar a referência", "Remover a referência", "Gerar as referências que faltam").
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { pasta_ficha } from '../../../backend/nucleo/caminhos'
import { criar_projeto } from '../../../backend/projetos/projetos'
import { criar_personagem, obter_personagem } from '../../../backend/personagens/personagens'
import { assinatura_candidata, prompt_referencia, seed_candidata } from '../../../backend/personagens/prompt_referencia'
import { VISUAIS } from '../../../backend/modelos/visuais'
import { esquema_personagem } from '../../../compartilhado/contratos/personagem'
import { esquema_job } from '../../../compartilhado/contratos/job'
import { canal_semente } from '../../apoio/canal_semente'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'
import { CATALOGO_IMAGEM_FAKE, instalar_kit_imagem } from '../../apoio/kit_imagem_fake'

const ctl = criar_manipulador_controlado()
const estilo_2d = VISUAIS.find((v) => v.id === 'desenho_2d')!.estilo_prompt
let dir: string
let workspace: string
let com_kit: InstanciaServidor
let sem_kit: InstanciaServidor
let base: string
let base_sem_kit: string

async function servidor(raiz_modelos: string, banco: string): Promise<InstanciaServidor> {
  const inst = criar_servidor({
    caminho_banco: path.join(dir, banco),
    porta: 0,
    manipuladores: { render_referencia: ctl.manipulador },
    deps_modelos: { raiz: raiz_modelos, catalogo: CATALOGO_IMAGEM_FAKE },
  })
  await inst.iniciar()
  const r = await fetch(`http://127.0.0.1:${inst.porta}/api/workspace`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caminho: workspace }),
  })
  expect(r.status).toBe(200)
  return inst
}

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rotaref-'))
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
  const raiz = path.join(dir, 'raiz')
  instalar_kit_imagem(raiz)
  com_kit = await servidor(raiz, 'com.sqlite')
  sem_kit = await servidor(path.join(dir, 'raiz_vazia'), 'sem.sqlite')
  base = `http://127.0.0.1:${com_kit.porta}`
  base_sem_kit = `http://127.0.0.1:${sem_kit.porta}`
})
afterAll(async () => {
  await com_kit?.parar()
  await sem_kit?.parar()
  rmSync(dir, { recursive: true, force: true })
})

let n = 0
function serie(inst: InstanciaServidor) {
  n++
  return criar_projeto(inst.banco, {
    titulo: `Série ${n}`, descricao: 'd', resolucao: '720p', duracao_cena_s: 5, num_cenas: 1,
    modo_voz: 'narrado', voz_narrador: 'pf_dora', canal_id: canal_semente(inst.banco), visual: 'desenho_2d',
  })
}
function ficha(inst: InstanciaServidor, projeto_id: string, nome: string, en: string | null = `a character called ${nome}`, tipo: 'personagem' | 'objeto' | 'cenario' = 'personagem') {
  const f = criar_personagem(inst.banco, projeto_id, { nome, descricao_visual: `${nome} em português`, tipo, ...(tipo === 'personagem' ? { genero: 'feminino' as const, voz: null } : {}) })
  if (en) inst.banco.prepare('UPDATE personagens SET descricao_visual_en = ? WHERE id = ?').run(en, f.id)
  return obter_personagem(inst.banco, projeto_id, f.id)!
}
const post = (url: string, corpo?: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) })
const candidatas = (id: string, b = base) => post(`${b}/api/personagens/${id}/referencia/candidatas`)
const jobs_da_ficha = (inst: InstanciaServidor, id: string) =>
  inst.banco.prepare('SELECT * FROM jobs WHERE referencia LIKE ? ORDER BY referencia').all(`ref_visual:${id}:%`) as Array<{ id: string; nome: string; prioridade: string; referencia: string; parametros: string }>

// Grava uma candidata pronta (arquivo + linha), como o job faz.
function pronta(inst: InstanciaServidor, alias: string, f: { id: string }, indice: number, conteudo = `png-${indice}`): void {
  const pasta = pasta_ficha(workspace, alias, f.id)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, `candidata_${indice}.png`), conteudo)
  inst.banco.prepare('INSERT OR REPLACE INTO candidatas_referencia (personagem_id, indice, assinatura, seed, criada_em) VALUES (?, ?, ?, ?, ?)').run(f.id, indice, `sig-${indice}`, '1', 5000 + indice)
}
async function encerrar_jobs(inst: InstanciaServidor, id: string): Promise<void> {
  for (const j of jobs_da_ficha(inst, id)) {
    ctl.resolver(j.id)
    await inst.executor.aguardar(j.id)
  }
}

describe('POST /api/personagens/:id/referencia/candidatas', () => {
  it('202 com 4 jobs render_referencia interativos, referência por índice e prompt do tipo', async () => {
    const p = serie(com_kit)
    const f = ficha(com_kit, p.id, 'Ana')
    const r = await candidatas(f.id)
    expect(r.status).toBe(202)
    const { jobs } = (await r.json()) as { jobs: unknown[] }
    expect(jobs).toHaveLength(4)
    const parsed = jobs.map((j) => esquema_job.parse(j))
    expect(parsed.map((j) => j.referencia)).toEqual([1, 2, 3, 4].map((i) => `ref_visual:${f.id}:${i}`))
    for (const j of parsed) expect(j).toMatchObject({ nome: 'render_referencia', prioridade: 'interativo' })

    const esperado = prompt_referencia(f, estilo_2d)
    const linhas = jobs_da_ficha(com_kit, f.id)
    linhas.forEach((l, i) => {
      expect(JSON.parse(l.parametros)).toMatchObject({
        ficha_id: f.id, alias: p.alias, workspace, indice: i + 1,
        prompt: esperado.positivo, largura: 832, altura: 1216,
        seed: seed_candidata(f.seed, 1, i + 1), assinatura: assinatura_candidata(esperado),
      })
    })
    expect(com_kit.banco.prepare('SELECT referencia_rodada AS r FROM personagens WHERE id = ?').get(f.id)).toEqual({ r: 1 })
    await encerrar_jobs(com_kit, f.id)
  })

  it('rodada nova substitui as candidatas (linhas e arquivos), muda os seeds e mantém a aprovada', async () => {
    const p = serie(com_kit)
    const f = ficha(com_kit, p.id, 'Bia')
    await candidatas(f.id)
    await encerrar_jobs(com_kit, f.id)
    for (const i of [1, 2, 3, 4]) pronta(com_kit, p.alias, f, i)
    const pasta = pasta_ficha(workspace, p.alias, f.id)
    const aprovar = await post(`${base}/api/personagens/${f.id}/referencia/aprovar`, { indice: 2 })
    expect(aprovar.status).toBe(200)
    const seeds1 = jobs_da_ficha(com_kit, f.id).map((l) => (JSON.parse(l.parametros) as { seed: number }).seed)

    com_kit.banco.prepare('DELETE FROM jobs WHERE referencia LIKE ?').run(`ref_visual:${f.id}:%`)
    const r = await candidatas(f.id)
    expect(r.status).toBe(202)
    expect(com_kit.banco.prepare('SELECT count(*) AS n FROM candidatas_referencia WHERE personagem_id = ?').get(f.id)).toEqual({ n: 0 })
    for (const i of [1, 2, 3, 4]) expect(existsSync(path.join(pasta, `candidata_${i}.png`))).toBe(false)
    expect(readFileSync(path.join(pasta, 'referencia.png'), 'utf8')).toBe('png-2')
    const seeds2 = jobs_da_ficha(com_kit, f.id).map((l) => (JSON.parse(l.parametros) as { seed: number }).seed)
    expect(seeds2.some((s) => seeds1.includes(s))).toBe(false)
    expect(com_kit.banco.prepare('SELECT referencia_rodada AS r, referencia_indice AS i FROM personagens WHERE id = ?').get(f.id)).toEqual({ r: 2, i: 2 })
    await encerrar_jobs(com_kit, f.id)
  })

  it('tamanhos por tipo: objeto 1024x1024 e cenário 1280x720', async () => {
    const p = serie(com_kit)
    const o = ficha(com_kit, p.id, 'Ovo', 'a golden egg', 'objeto')
    const c = ficha(com_kit, p.id, 'Cabana', 'a wooden cabin', 'cenario')
    await candidatas(o.id)
    await candidatas(c.id)
    const tam = (id: string) => { const q = JSON.parse(jobs_da_ficha(com_kit, id)[0].parametros) as { largura: number; altura: number }; return [q.largura, q.altura] }
    expect(tam(o.id)).toEqual([1024, 1024])
    expect(tam(c.id)).toEqual([1280, 720])
    await encerrar_jobs(com_kit, o.id)
    await encerrar_jobs(com_kit, c.id)
  })

  it('404 para ficha inexistente', async () => {
    const r = await candidatas('nao-existe')
    expect(r.status).toBe(404)
    expect(((await r.json()) as { erro: string; sugestao: string }).sugestao).toBeTruthy()
  })

  it('409 sem a ficha em inglês, com sugestão de traduzir, e nenhum job', async () => {
    const f = ficha(com_kit, serie(com_kit).id, 'Cris', null)
    const r = await candidatas(f.id)
    expect(r.status).toBe(409)
    const corpo = (await r.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toMatch(/inglês/i)
    expect(corpo.sugestao).toMatch(/tradu/i)
    expect(jobs_da_ficha(com_kit, f.id)).toHaveLength(0)
  })

  it('409 com a rodada em andamento: a fila continua com 4 jobs', async () => {
    const f = ficha(com_kit, serie(com_kit).id, 'Duda')
    expect((await candidatas(f.id)).status).toBe(202)
    const r = await candidatas(f.id)
    expect(r.status).toBe(409)
    expect(((await r.json()) as { sugestao: string }).sugestao).toBeTruthy()
    expect(jobs_da_ficha(com_kit, f.id)).toHaveLength(4)
    expect(com_kit.banco.prepare('SELECT referencia_rodada AS r FROM personagens WHERE id = ?').get(f.id)).toEqual({ r: 1 })
    await encerrar_jobs(com_kit, f.id)
  })

  it('422 sem o kit imagem, citando o kit, e nenhum job', async () => {
    const f = ficha(sem_kit, serie(sem_kit).id, 'Eva')
    const r = await candidatas(f.id, base_sem_kit)
    expect(r.status).toBe(422)
    const corpo = (await r.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toMatch(/Imagem/)
    expect(corpo.sugestao).toBeTruthy()
    expect(jobs_da_ficha(sem_kit, f.id)).toHaveLength(0)
  })
})

describe('POST /api/personagens/:id/referencia/aprovar', () => {
  it('copia a candidata e devolve a ficha com a referência aprovada', async () => {
    const p = serie(com_kit)
    const f = ficha(com_kit, p.id, 'Fabi')
    pronta(com_kit, p.alias, f, 1)
    pronta(com_kit, p.alias, f, 2, 'bytes-2')
    const r = await post(`${base}/api/personagens/${f.id}/referencia/aprovar`, { indice: 2 })
    expect(r.status).toBe(200)
    const { personagem } = (await r.json()) as { personagem: unknown }
    const ficha_resp = esquema_personagem.parse(personagem)
    expect(ficha_resp.referencia).toMatchObject({ aprovada: true, indice: 2 })
    expect(ficha_resp.referencia.url).toContain('/referencia.png?v=')
    expect(readFileSync(path.join(pasta_ficha(workspace, p.alias, f.id), 'referencia.png'), 'utf8')).toBe('bytes-2')
  })

  it('400 para índice fora de 1 a 4, ausente ou chave desconhecida; 404 e 409', async () => {
    const p = serie(com_kit)
    const f = ficha(com_kit, p.id, 'Gabi')
    pronta(com_kit, p.alias, f, 1)
    for (const corpo of [{ indice: 0 }, { indice: 5 }, { indice: 1.5 }, {}, { indice: 1, x: 1 }, { indice: '1' }]) {
      expect((await post(`${base}/api/personagens/${f.id}/referencia/aprovar`, corpo)).status, JSON.stringify(corpo)).toBe(400)
    }
    expect((await post(`${base}/api/personagens/nao-existe/referencia/aprovar`, { indice: 1 })).status).toBe(404)
    const r = await post(`${base}/api/personagens/${f.id}/referencia/aprovar`, { indice: 3 })
    expect(r.status).toBe(409)
    expect(((await r.json()) as { sugestao: string }).sugestao).toBeTruthy()
    expect(obter_personagem(com_kit.banco, p.id, f.id)!.referencia.aprovada).toBe(false)
  })
})

describe('DELETE /api/personagens/:id/referencia', () => {
  it('apaga a referência, mantém as candidatas e responde 200 também sem referência', async () => {
    const p = serie(com_kit)
    const f = ficha(com_kit, p.id, 'Hana')
    pronta(com_kit, p.alias, f, 1)
    await post(`${base}/api/personagens/${f.id}/referencia/aprovar`, { indice: 1 })
    const r = await fetch(`${base}/api/personagens/${f.id}/referencia`, { method: 'DELETE' })
    expect(r.status).toBe(200)
    const { personagem } = (await r.json()) as { personagem: { referencia: { aprovada: boolean; candidatas: unknown[] } } }
    expect(personagem.referencia.aprovada).toBe(false)
    expect(personagem.referencia.candidatas).toHaveLength(1)
    expect(existsSync(path.join(pasta_ficha(workspace, p.alias, f.id), 'referencia.png'))).toBe(false)
    expect((await fetch(`${base}/api/personagens/${f.id}/referencia`, { method: 'DELETE' })).status).toBe(200)
    expect((await fetch(`${base}/api/personagens/nao-existe/referencia`, { method: 'DELETE' })).status).toBe(404)
  })
})

describe('POST /api/projetos/:id/referencias/candidatas (as que faltam)', () => {
  it('só as fichas sem nada: a aprovada e as sem inglês não geram jobs; as sem inglês vão em puladas', async () => {
    const p = serie(com_kit)
    const ana = ficha(com_kit, p.id, 'Ana')
    const leo = ficha(com_kit, p.id, 'Léo')
    const cabana = ficha(com_kit, p.id, 'Cabana', null, 'cenario')
    pronta(com_kit, p.alias, ana, 1)
    await post(`${base}/api/personagens/${ana.id}/referencia/aprovar`, { indice: 1 })

    const r = await post(`${base}/api/projetos/${p.id}/referencias/candidatas`)
    expect(r.status).toBe(202)
    const corpo = (await r.json()) as { jobs: Array<{ referencia: string }>; puladas: Array<{ id: string; nome: string; motivo: string }> }
    expect(corpo.jobs).toHaveLength(4)
    expect(corpo.jobs.every((j) => j.referencia.startsWith(`ref_visual:${leo.id}:`))).toBe(true)
    expect(corpo.puladas).toEqual([{ id: cabana.id, nome: 'Cabana', motivo: expect.stringMatching(/inglês/i) }])
    expect(jobs_da_ficha(com_kit, ana.id)).toHaveLength(0)

    // Segundo pedido: o Léo tem rodada ativa e nada mais falta.
    const de_novo = await post(`${base}/api/projetos/${p.id}/referencias/candidatas`)
    expect(de_novo.status).toBe(202)
    expect(((await de_novo.json()) as { jobs: unknown[] }).jobs).toHaveLength(0)
    await encerrar_jobs(com_kit, leo.id)
  })

  it('404 para projeto inexistente; 422 sem o kit imagem, sem enfileirar nada', async () => {
    expect((await post(`${base}/api/projetos/nao-existe/referencias/candidatas`)).status).toBe(404)
    const p = serie(sem_kit)
    const f = ficha(sem_kit, p.id, 'Ivo')
    const r = await post(`${base_sem_kit}/api/projetos/${p.id}/referencias/candidatas`)
    expect(r.status).toBe(422)
    expect(((await r.json()) as { erro: string }).erro).toMatch(/Imagem/)
    expect(jobs_da_ficha(sem_kit, f.id)).toHaveLength(0)
  })
})
