// episodios-e-documento · 4.5 · 4.10 · Rotas de episódios (jobs por bloco `ep_<n>_b<k>`) (spec episodios) e roteiro da pipeline (spec enredo-cenas).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { pasta_cena, pasta_projeto } from '../../../backend/nucleo/caminhos'
import { canal_padrao } from '../../apoio/canal_padrao'
import { aprovar_pacotes_de_teste, rascunho_de_pacote_de_teste } from '../../apoio/pacote_aprovado'

const TOKEN = 'token-de-teste'
let dir: string
let inst: InstanciaServidor
let base: string
let id: string
let relogio = 1_000

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-eps-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    seguranca: { token: TOKEN, origens: [] },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  id = await criar_projeto()
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

async function criar_projeto(): Promise<string> {
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Gangoy-Token': TOKEN },
    body: JSON.stringify({ titulo: 'Projeto Episódios', num_cenas: 6, canal_id: await canal_padrao(base, { 'X-Gangoy-Token': TOKEN }), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status).toBe(201)
  return ((await res.json()) as { projeto: { id: string } }).projeto.id
}

function req(metodo: string, caminho: string): Promise<Response> {
  return fetch(`${base}${caminho}`, { method: metodo, headers: { 'X-Gangoy-Token': TOKEN } })
}

function plano(...titulos: string[]): void {
  titulos.forEach((t, i) => {
    inst.banco.prepare('INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES (?, ?, ?, ?)').run(id, i + 1, t, `Resumo ${i + 1}`)
  })
}

// Cenas com ordem global e o episódio de cada uma; atualiza `num_cenas`.
function cenas(...episodios: number[]): void {
  episodios.forEach((ep, i) => {
    inst.banco
      .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, prompt_visual, texto_fala, falante, duracao_s, seed, criado_em, episodio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), id, i + 1, `Cena ${i + 1}`, 'visual', 'fala', 'narrador', 4, 1, 1, ep)
  })
  inst.banco.prepare('UPDATE projetos SET num_cenas = ? WHERE id = ?').run(episodios.length, id)
}

// episodio-concluido-e-continuacao 1.4: marca episódios como concluídos direto no banco.
function concluidos(...numeros: number[]): void {
  for (const n of numeros) inst.banco.prepare('UPDATE episodios SET concluido_em = ?, memoria = ? WHERE projeto_id = ? AND numero = ?').run(1234, `Memória ${n}`, id, n)
}

function aprovar(): void {
  inst.banco.prepare('UPDATE projetos SET plano_aprovado_em = ? WHERE id = ?').run(Date.now(), id)
}

function total_jobs(): number {
  return (inst.banco.prepare('SELECT COUNT(*) AS n FROM jobs WHERE projeto_id = ?').get(id) as { n: number }).n
}

function job(referencia: string, status: string, mensagem: string | null = null): void {
  relogio += 10
  inst.banco
    .prepare('INSERT INTO jobs (id, nome, gpu, prioridade, status, referencia, projeto_id, mensagem, criado_em) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?)')
    .run(randomUUID(), referencia.endsWith(':final') ? 'gerar_enredo' : 'gerar_cenas_episodio', 'interativo', status, referencia, id, mensagem, relogio)
}

interface ItemEp { termos_sem_fonte?: number; numero: number; titulo: string; resumo: string; cenas: number; duracao_s: number; estado: string; motivo?: string; paginas?: string | null; concluido?: boolean; memoria?: string | null; final?: { existe: boolean; desatualizado: boolean } }

async function listar(proj = id): Promise<ItemEp[]> {
  const res = await req('GET', `/api/projetos/${proj}/episodios`)
  expect(res.status).toBe(200)
  return ((await res.json()) as { episodios: ItemEp[] }).episodios
}

describe('episodios-e-documento 4.5 — Estado por episódio', () => {
  it('combina jobs e cenas: pronto, erro com motivo, andamento e pendente, em ordem', async () => {
    plano('Um', 'Dois', 'Três', 'Quatro')
    cenas(1, 1, 2)
    job(`enredo:${id}:ep_1_b1`, 'concluido')
    job(`enredo:${id}:ep_1_b2`, 'concluido')
    job(`enredo:${id}:ep_2_b1`, 'concluido')
    job(`enredo:${id}:ep_2_b2`, 'erro', 'O modelo devolveu cenas inválidas.')
    job(`enredo:${id}:ep_3_b1`, 'executando')
    const eps = await listar()
    expect(eps.map((e) => e.numero)).toEqual([1, 2, 3, 4])
    expect(eps[0]).toMatchObject({ titulo: 'Um', resumo: 'Resumo 1', cenas: 2, duracao_s: 8, estado: 'pronto' })
    expect(eps[1]).toMatchObject({ estado: 'erro', motivo: 'O modelo devolveu cenas inválidas.', cenas: 1, duracao_s: 4 })
    expect(eps[2]).toMatchObject({ estado: 'andamento', cenas: 0 })
    expect(eps[3]).toMatchObject({ estado: 'pendente', cenas: 0, duracao_s: 0 })
  })

  it('vale o último job do episódio; sem job mas com cenas é pronto', async () => {
    plano('Um', 'Dois')
    cenas(1, 2)
    job(`enredo:${id}:ep_1_b2`, 'erro', 'falhou antes')
    job(`enredo:${id}:ep_1_b1`, 'pendente')
    const eps = await listar()
    expect(eps[0].estado).toBe('andamento')
    expect(eps[0].motivo).toBeUndefined()
    expect(eps[1].estado).toBe('pronto')
  })

  it('ep_1 não se confunde com ep_10: cada episódio vê só os próprios blocos', async () => {
    plano(...Array.from({ length: 10 }, (_, i) => `E${i + 1}`))
    cenas(1)
    job(`enredo:${id}:ep_1_b1`, 'concluido')
    job(`enredo:${id}:ep_10_b1`, 'erro', 'falha no dez')
    job(`enredo:${id}:ep_10x_b1`, 'executando')
    const eps = await listar()
    expect(eps[0]).toMatchObject({ numero: 1, estado: 'pronto' })
    expect(eps[0].motivo).toBeUndefined()
    expect(eps[9]).toMatchObject({ numero: 10, estado: 'erro', motivo: 'falha no dez' })
  })

  it('projeto sem linhas em episodios vira um episódio 1 com as cenas existentes', async () => {
    cenas(1, 1, 1)
    expect(await listar()).toEqual([{ numero: 1, titulo: '', resumo: '', cenas: 3, duracao_s: 12, estado: 'pronto', paginas: null, frases_faltando: 0, termos_sem_fonte: 0, momentos: [], concluido: false, memoria: null, final: { existe: false, desatualizado: false } }])
  })

  it('projeto sem episódios e sem cenas → um episódio 1 pendente', async () => {
    expect(await listar()).toEqual([{ numero: 1, titulo: '', resumo: '', cenas: 0, duracao_s: 0, estado: 'pendente', paginas: null, frases_faltando: 0, termos_sem_fonte: 0, momentos: [], concluido: false, memoria: null, final: { existe: false, desatualizado: false } }])
  })

  it('resumo-fiel-documento 3.4: a listagem devolve termos_sem_fonte do episódio', async () => {
    plano('Um', 'Dois')
    inst.banco.prepare('UPDATE episodios SET termos_sem_fonte = 1 WHERE projeto_id = ? AND numero = 1').run(id)
    expect((await listar()).map((e) => e.termos_sem_fonte)).toEqual([1, 0])
  })

  it('projeto inexistente → 404', async () => {
    const res = await req('GET', '/api/projetos/nao-existe/episodios')
    expect(res.status).toBe(404)
  })
})

describe('episodios-e-documento 4.5 — Recomeçar do episódio 2', () => {
  it('apaga as cenas dos episódios 2 e 3, mantém o 1 e enfileira ep_2_b1 com 202', async () => {
    plano('Um', 'Dois', 'Três')
    cenas(1, 1, 2, 2, 3)
    concluidos(1)
    aprovar()
    aprovar_pacotes_de_teste(inst.banco, id)
    const antes = inst.banco.prepare('SELECT id FROM cenas WHERE projeto_id = ? AND episodio = 1 ORDER BY ordem').all(id)
    const res = await req('POST', `/api/projetos/${id}/gerar-enredo/episodio/2`)
    expect(res.status).toBe(202)
    const corpo = (await res.json()) as { jobs: Array<{ id: string; referencia: string }> }
    expect(corpo.jobs).toHaveLength(1)
    expect(corpo.jobs[0].referencia).toBe(`enredo:${id}:ep_2_b1`)
    const depois = inst.banco.prepare('SELECT id FROM cenas WHERE projeto_id = ? ORDER BY ordem').all(id)
    expect(depois).toEqual(antes)
    expect((inst.banco.prepare('SELECT ordem FROM cenas WHERE projeto_id = ? ORDER BY ordem').all(id) as Array<{ ordem: number }>).map((c) => c.ordem)).toEqual([1, 2])
    expect(total_jobs()).toBe(1)
    expect((inst.banco.prepare('SELECT num_cenas FROM projetos WHERE id = ?').get(id) as { num_cenas: number }).num_cenas).toBe(2)
    const linha = inst.banco.prepare('SELECT nome, prioridade, parametros FROM jobs WHERE id = ?').get(corpo.jobs[0].id) as { nome: string; prioridade: string; parametros: string }
    expect(linha.nome).toBe('gerar_cenas_episodio')
    expect(linha.prioridade).toBe('interativo')
    expect(JSON.parse(linha.parametros)).toEqual({ projeto_id: id, episodio: 2, bloco: 1 })
  })

  it('Recomeçar do episódio 2: o 1 continua concluído, o 2 é regerado sem conclusão e o 3 fica sem cenas nem job', async () => {
    plano('Um', 'Dois', 'Três')
    cenas(1, 2, 3)
    concluidos(1, 2)
    aprovar()
    aprovar_pacotes_de_teste(inst.banco, id)
    const antes = inst.banco.prepare('SELECT id FROM cenas WHERE projeto_id = ? AND episodio = 1').all(id)
    const res = await req('POST', `/api/projetos/${id}/gerar-enredo/episodio/2`)
    expect(res.status).toBe(202)
    expect(inst.banco.prepare('SELECT id FROM cenas WHERE projeto_id = ? AND episodio = 1').all(id)).toEqual(antes)
    const eps = await listar()
    expect(eps[0]).toMatchObject({ concluido: true, memoria: 'Memória 1', cenas: 1 })
    expect(eps[1]).toMatchObject({ concluido: false, memoria: null, cenas: 0 })
    expect(eps[2]).toMatchObject({ concluido: false, memoria: null, cenas: 0 })
    expect(total_jobs()).toBe(1)
    expect((inst.banco.prepare('SELECT COUNT(*) AS n FROM pacotes WHERE projeto_id = ?').get(id) as { n: number }).n).toBe(3)
  })

  it('episódio sem pacote aprovado → 409 citando o pacote, sem apagar cena nem criar job', async () => {
    plano('Um', 'Dois')
    cenas(1, 1, 2)
    aprovar()
    for (const preparar of [() => undefined, () => rascunho_de_pacote_de_teste(inst.banco, id, 1)]) {
      preparar()
      const res = await req('POST', `/api/projetos/${id}/gerar-enredo/episodio/1`)
      expect(res.status).toBe(409)
      expect(((await res.json()) as { erro: string }).erro).toMatch(/pacote/i)
      expect((inst.banco.prepare('SELECT COUNT(*) AS n FROM cenas WHERE projeto_id = ?').get(id) as { n: number }).n).toBe(3)
      expect(total_jobs()).toBe(0)
    }
  })

  it('episódio inexistente → 404 e as cenas ficam', async () => {
    plano('Um', 'Dois')
    cenas(1, 2)
    aprovar()
    const res = await req('POST', `/api/projetos/${id}/gerar-enredo/episodio/5`)
    expect(res.status).toBe(404)
    expect((inst.banco.prepare('SELECT COUNT(*) AS n FROM cenas WHERE projeto_id = ?').get(id) as { n: number }).n).toBe(2)
  })

  it('projeto inexistente → 404', async () => {
    expect((await req('POST', '/api/projetos/nao-existe/gerar-enredo/episodio/1')).status).toBe(404)
  })

  it('projeto sem plano de episódios → 422 com sugestão', async () => {
    cenas(1)
    const res = await req('POST', `/api/projetos/${id}/gerar-enredo/episodio/1`)
    expect(res.status).toBe(422)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toMatch(/plano/i)
    expect(corpo.sugestao).toBeTruthy()
    expect((inst.banco.prepare('SELECT COUNT(*) AS n FROM cenas WHERE projeto_id = ?').get(id) as { n: number }).n).toBe(1)
  })
})

describe('resumo-geral-aprovado 1.3 — Validações do episódio e listagem', () => {
  it('Episódio fora da ordem: só o 1 tem cenas, pedir o 3 → 409 citando o episódio 2, sem job', async () => {
    plano('Um', 'Dois', 'Três')
    cenas(1)
    aprovar()
    const res = await req('POST', `/api/projetos/${id}/gerar-enredo/episodio/3`)
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toMatch(/episódio 2/)
    expect(total_jobs()).toBe(0)
    expect((inst.banco.prepare('SELECT COUNT(*) AS n FROM cenas WHERE projeto_id = ?').get(id) as { n: number }).n).toBe(1)
  })

  it('Episódio fora da ordem: o 1 tem cenas mas não está concluído, pedir o 2 → 409 citando a conclusão, sem job', async () => {
    plano('Um', 'Dois')
    cenas(1)
    aprovar()
    const res = await req('POST', `/api/projetos/${id}/gerar-enredo/episodio/2`)
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toMatch(/Conclua o episódio 1/)
    expect(total_jobs()).toBe(0)
  })

  it('Plano não aprovado → 409 e nenhum job', async () => {
    plano('Um', 'Dois')
    const res = await req('POST', `/api/projetos/${id}/gerar-enredo/episodio/1`)
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toMatch(/aprovado/)
    expect(total_jobs()).toBe(0)
  })

  it('Plano e momentos na listagem: sem documento e não aprovado, 3 momentos em cada episódio', async () => {
    plano('Um', 'Dois')
    inst.banco.prepare('UPDATE episodios SET blocos = ? WHERE projeto_id = ?').run(JSON.stringify(['a', 'b', 'c']), id)
    const res = await req('GET', `/api/projetos/${id}/episodios`)
    const corpo = (await res.json()) as { plano_aprovado: boolean; episodios: Array<{ momentos: string[] }> }
    expect(corpo.plano_aprovado).toBe(false)
    expect(corpo.episodios.map((e) => e.momentos)).toEqual([['a', 'b', 'c'], ['a', 'b', 'c']])
    aprovar()
    expect(((await (await req('GET', `/api/projetos/${id}/episodios`)).json()) as { plano_aprovado: boolean }).plano_aprovado).toBe(true)
  })

  it('com documento a lista de momentos é vazia', async () => {
    plano('Um')
    inst.banco.prepare('UPDATE episodios SET blocos = ?, texto_fonte = ? WHERE projeto_id = ?').run(JSON.stringify(['a']), 'trecho', id)
    expect((await listar())[0]).toMatchObject({ momentos: [] })
  })
})

describe('episodios-e-documento 4.5 — roteiro na pipeline', () => {
  async function roteiro(): Promise<{ estado: string; motivo?: string }> {
    const res = await req('GET', `/api/projetos/${id}/pipeline`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { etapas: Array<{ id: string; estado: string; motivo?: string }> }
    return corpo.etapas.find((e) => e.id === 'roteiro')!
  }

  it('erro no bloco 2 do episódio 2 → roteiro em erro com "Falha no episódio 2 (bloco 2): <msg>"', async () => {
    plano('Um', 'Dois')
    cenas(1)
    job(`enredo:${id}:final`, 'concluido')
    job(`enredo:${id}:ep_1_b1`, 'concluido')
    job(`enredo:${id}:ep_2_b1`, 'concluido')
    job(`enredo:${id}:ep_2_b2`, 'erro', 'cenas inválidas')
    const r = await roteiro()
    expect(r.estado).toBe('erro')
    expect(r.motivo).toBe('Falha no episódio 2 (bloco 2): cenas inválidas')
  })

  it('job de episódio pendente/executando → roteiro em andamento', async () => {
    plano('Um', 'Dois')
    cenas(1)
    job(`enredo:${id}:final`, 'concluido')
    job(`enredo:${id}:ep_2_b1`, 'executando')
    expect((await roteiro()).estado).toBe('andamento')
  })
})

describe('episodios-e-documento 1.8 — Páginas na listagem', () => {
  // Posição 1 é o rótulo "i", posição 2 é "ii" e a partir da 3 o rótulo é a posição menos 2.
  function paginas(total: number, com_rotulos: boolean): void {
    const romanos = ['i', 'ii']
    for (let p = 1; p <= total; p++) {
      const rotulo = !com_rotulos ? null : p <= 2 ? romanos[p - 1] : String(p - 2)
      inst.banco
        .prepare('INSERT INTO documento_paginas (projeto_id, numero, rotulo, texto) VALUES (?, ?, ?, ?)')
        .run(id, p, rotulo, `Texto da posição ${p}`)
    }
  }

  function intervalo_do_episodio(numero: number, inicio: number | null, fim: number | null): void {
    inst.banco
      .prepare('UPDATE episodios SET pagina_inicio = ?, pagina_fim = ? WHERE projeto_id = ? AND numero = ?')
      .run(inicio, fim, id, numero)
  }

  it('usa os rótulos do PDF: posições 19 a 25 (rótulos "17" a "23") viram "17–23"', async () => {
    plano('Um', 'Dois', 'Três')
    paginas(30, true)
    intervalo_do_episodio(2, 19, 25)
    const eps = await listar()
    expect(eps[1].paginas).toBe('17–23')
    expect(eps[0].paginas).toBeNull()
  })

  it('episódio de uma página só mostra só o número do rótulo', async () => {
    plano('Um', 'Dois')
    paginas(30, true)
    intervalo_do_episodio(1, 3, 3)
    expect((await listar())[0].paginas).toBe('1')
  })

  it('sem documento (episódio sem intervalo) → paginas nulo', async () => {
    plano('Um')
    cenas(1)
    expect((await listar())[0].paginas).toBeNull()
  })

  it('projeto sem páginas sem rótulo usa as posições', async () => {
    plano('Um', 'Dois')
    paginas(30, false)
    intervalo_do_episodio(2, 19, 25)
    expect((await listar())[1].paginas).toBe('19–25')
  })
})

describe('episodio-concluido-e-continuacao 1.2 — Conclusão e vídeo final na listagem', () => {
  it('Conclusão e vídeo final na listagem', async () => {
    const workspace = path.join(dir, 'ws')
    mkdirSync(workspace, { recursive: true })
    const put = await fetch(`${base}/api/workspace`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Gangoy-Token': TOKEN },
      body: JSON.stringify({ caminho: workspace }),
    })
    expect(put.status).toBe(200)
    const { alias } = inst.banco.prepare('SELECT alias FROM projetos WHERE id = ?').get(id) as { alias: string }
    plano('Um', 'Dois')
    cenas(1, 2)
    inst.banco.prepare('UPDATE episodios SET concluido_em = ?, memoria = ? WHERE projeto_id = ? AND numero = 1').run(1234, 'Resumo da memória', id)
    // Episódio 2 = cena de ordem 2: áudio novo (mtime 2000) e final velho (mtime 1000).
    const dir_cena = pasta_cena(workspace, alias, 2)
    mkdirSync(dir_cena, { recursive: true })
    writeFileSync(path.join(dir_cena, 'audio.wav'), 'x')
    utimesSync(path.join(dir_cena, 'audio.wav'), 2000, 2000)
    const final = path.join(pasta_projeto(workspace, alias), 'video_final_ep2.mp4')
    writeFileSync(final, 'mp4-falso')
    utimesSync(final, 1000, 1000)
    // Critério do final desatualizado: a linha do tempo do episódio 2 foi gravada depois do final (1000 s).
    inst.banco.prepare(`INSERT INTO linhas_do_tempo (projeto_id, episodio, versao, conteudo, ajustes, assinaturas, criada_em, atualizada_em) VALUES (?, ?, 1, '{}', '{}', '{}', ?, ?) ON CONFLICT (projeto_id, episodio) DO UPDATE SET atualizada_em = excluded.atualizada_em`).run(id, 2, 1, 2_000_000)

    const eps = await listar()
    expect(eps[0]).toMatchObject({ numero: 1, concluido: true, memoria: 'Resumo da memória', final: { existe: false, desatualizado: false } })
    expect(eps[1]).toMatchObject({ numero: 2, concluido: false, memoria: null, final: { existe: true, desatualizado: true } })
  })
})
