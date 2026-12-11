// F1 · T-4 · Enredo via Ollama + Cenas (C-3, C-4):
//  - seed_cena_deterministico: mesmo projeto_id + ordem → mesmo hex 64; ordem dif → seeds dif
//  - montar_prompt_inclui_campos: prompt tem título, num_cenas, personagens
//  - enredo_valido_cria_cenas_ordenadas: Ollama fake POST /api/chat JSON válido com 3 cenas
//    → API devolve enredo + 3 cenas ordem 1/2/3 com seeds hex 64 determinísticos;
//    GET /api/projetos/:id/cenas devolve a lista ordenada; projeto.atualizado_em atualizado
//  - enredo_invalido_retorna_erro: Ollama fake JSON sem "cenas" → 422 com `erro` + `sugestao`
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { abrir_banco, definir_config } from '../../../backend/nucleo/banco'
import { criar_projeto } from '../../../backend/projetos/projetos'
import {
  computar_seed_cena,
  gerar_enredo,
  listar_cenas,
  montar_prompt,
  type FuncaoChatOllama,
} from '../../../backend/roteiro/enredo'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { definir_modelo_de_teste } from '../../apoio/auxiliar_enredo'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
// episodios-e-documento · 4.4 · espera a cadeia do enredo (plano + episódios).
import { gerar_enredo_e_aguardar_cadeia as gerar_enredo_e_aguardar, resposta_fake_em_fases } from '../../apoio/auxiliar_enredo'
import { canal_padrao } from '../../apoio/canal_padrao'

// Constrói um fake Ollama: quando modelo === 'modelo-erro', devolve JSON inválido
// (sem chave "cenas"); caso contrário, JSON válido com 3 cenas ordenadas.
function criar_ollama_fake(): Promise<{ server: Server; url: string }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method !== 'POST' || req.url !== '/api/chat') {
        res.writeHead(404).end()
        return
      }
      let body = ''
      req.on('data', (chunk: string) => { body += chunk })
      req.on('end', () => {
        let modelo = ''
        try { modelo = (JSON.parse(body).model as string) ?? '' } catch { /* ignora parse fail */ }

        const resposta = modelo === 'modelo-erro'
          ? { ok: true, enredo: 'Texto sem o campo cenas' }
          : {
              ok: true,
              enredo: 'Enredo de teste: Ana descobre o mapa mágico e parte em aventura.',
              cenas: [
                { ordem: 1, descricao: 'Ana encontra o mapa no jardim de flores', texto_fala: 'Olha só que mapa!', falante: 'Ana', prompt_visual: 'a quiet scene', duracao_s: 5 },
                { ordem: 2, descricao: 'Ana e Bruno atravessam a floresta encantada', texto_fala: 'Vamos com calma.', falante: 'Bruno', prompt_visual: 'a quiet scene', duracao_s: 5 },
                { ordem: 3, descricao: 'Chegam ao castelo e ativam o portal dimensionai', texto_fala: 'O portal está aberto.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5 },
              ],
            }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        // episodios-e-documento · 4.4 · enredo em cadeia: plano (1 episódio) e depois as cenas.
        res.end(JSON.stringify({ message: { role: 'assistant', content: JSON.stringify(resposta_fake_em_fases(body, resposta)) } }))
      })
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({ server, url: `http://127.0.0.1:${port}` })
    })
  })
}

let dir_app: string
let dir_mod: string
let inst: InstanciaServidor | null
let base: string
let ollama_fake: { server: Server; url: string } | null

beforeAll(async () => {
  ollama_fake = await criar_ollama_fake()
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-f1-enredo-api-'))
  inst = criar_servidor(
    path.join(dir_app, 'gangoy.sqlite'),
    0,
    fonte_sistema,
    ollama_fake.url,
  )
  definir_modelo_de_teste(inst.banco)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  dir_mod = mkdtempSync(path.join(tmpdir(), 'gangoy-f1-enredo-mod-'))
})

afterAll(() => {
  void inst?.parar()
  ollama_fake?.server.close()
  for (const dir of [dir_app, dir_mod]) {
    try { rmSync(dir, { recursive: true, force: true }) } catch { /* já removido */ }
  }
})

// ── Funções puras (sem HTTP, sem banco) ─────────────────────────────────────

describe('F1 T-4 — computar_seed_cena (DT-3)', () => {
  it('seed_cena_deterministico: mesmo projeto_id + ordem → mesmo hex 64; ordem/projeto dif → seeds dif', () => {
    const a = computar_seed_cena('projeto-x', 1)
    const b = computar_seed_cena('projeto-x', 1)
    const c = computar_seed_cena('projeto-x', 2)
    const d = computar_seed_cena('projeto-y', 1)

    expect(a).toEqual(b)          // idempotente
    expect(a).toHaveLength(64)    // hex SHA-256 = 64 chars
    expect(a).not.toEqual(c)     // ordem diferente
    expect(a).not.toEqual(d)     // projeto diferente
  })
})

describe('F1 T-4 — montar_prompt', () => {
  it('montar_prompt_inclui_campos: título, num_cenas, personagens presentes no prompt', () => {
    const projeto = {
      titulo: 'Meu Filme',
      descricao: 'Uma aventura mágica',
      num_cenas: 5,
    }
    const personagens = [
      { id: '1', projeto_id: 'p1', nome: 'Ana', descricao_visual: 'Garota ruiva de óculos', seed: 'x'.repeat(64), voz: null, genero: null, tipo: 'personagem' as const, faixa_etaria: null, origem: 'usuario' as const, criado_em: 0, descricao_visual_en: null, traducao_desatualizada: false, referencia: { aprovada: false, url: null, indice: null, desatualizada: false, candidatas: [], gerando: false } },
      { id: '2', projeto_id: 'p1', nome: 'Bruno', descricao_visual: 'Menino com mochila', seed: 'y'.repeat(64), voz: null, genero: null, tipo: 'personagem' as const, faixa_etaria: null, origem: 'usuario' as const, criado_em: 0, descricao_visual_en: null, traducao_desatualizada: false, referencia: { aprovada: false, url: null, indice: null, desatualizada: false, candidatas: [], gerando: false } },
    ]
    const prompt = montar_prompt(projeto, personagens)
    expect(prompt).toContain('Meu Filme')
    expect(prompt).toMatch(/5/)
    expect(prompt).toContain('Ana')
    expect(prompt).toContain('Bruno')
    expect(prompt).toContain('Garota ruiva de óculos')
  })
})

// ── Fluxo via API + Ollama fake ──────────────────────────────────────────────

describe('F1 T-4 — enredo válido (C-3 happy path)', () => {
  it('enredo_valido_cria_cenas_ordenadas: Ollama fake JSON válido → 3 cenas ordem 1/2/3, seeds hex 64, GET /cenas ordenado', async () => {
    // Cria projeto via API
    const res_proj = await fetch(`${base}/api/projetos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ titulo: 'Projeto Enredo', num_cenas: 3, canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
    })
    expect(res_proj.status, 'criar_projeto deve devolver 201').toBe(201)
    const { projeto } = (await res_proj.json()) as { projeto: { id: string } }

    // F3 · T-3.2 · "falante" deve ser "narrador" ou personagem do projeto
    // (spec enredo-cenas): cria 'Ana' e 'Bruno' para os falantes do fake serem válidos.
    for (const nome of ['Ana', 'Bruno']) {
      const res_pers = await fetch(`${base}/api/projetos/${projeto.id}/personagens`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome, descricao_visual: 'personagem de teste' }),
      })
      expect(res_pers.status, `criar_personagem "${nome}" deve devolver 201`).toBe(201)
    }

    // Gera enredo via API (chat_ollama → fake HTTP → JSON válido)
    // projetos-e-cast · D-7 · A rota enfileira (202); o helper espera o job e lê o banco.
    const gerado = await gerar_enredo_e_aguardar(inst!, projeto.id)
    expect(gerado.job.status).toBe('concluido')
    const corpo = gerado as {
      enredo: string
      cenas: Array<{ ordem: number; descricao: string; seed: string }>
    }

    expect(corpo.enredo.length).toBeGreaterThan(0)
    expect(corpo.cenas.length).toBe(3)
    expect(corpo.cenas.map((c) => c.ordem)).toEqual([1, 2, 3])

    // Seeds hex 64, determinísticos e distintos
    for (const cena of corpo.cenas) expect(cena.seed).toHaveLength(64)
    expect(corpo.cenas[0].seed).not.toEqual(corpo.cenas[1].seed)
    expect(corpo.cenas[0].seed).toEqual(computar_seed_cena(projeto.id, 1))
    expect(corpo.cenas[2].seed).toEqual(computar_seed_cena(projeto.id, 3))

    // GET /api/projetos/:id/cenas → lista ordenada por ordem
    const res_cenas = await fetch(`${base}/api/projetos/${projeto.id}/cenas`)
    expect(res_cenas.status).toBe(200)
    const corpo_cenas = (await res_cenas.json()) as { cenas: Array<{ ordem: number; seed: string }> }
    expect(corpo_cenas.cenas.length).toBe(3)
    expect(corpo_cenas.cenas.map((c) => c.ordem)).toEqual([1, 2, 3])
    for (const c of corpo_cenas.cenas) expect(c.seed).toHaveLength(64)

    // Enredo salvo no projeto (DT-8)
    const res_proj2 = await fetch(`${base}/api/projetos/${projeto.id}`)
    expect(res_proj2.status).toBe(200)
    const { projeto: proj_det } = (await res_proj2.json()) as { projeto: { enredo: string | null } }
    expect(proj_det.enredo).toBeTruthy()
  })
})

describe('F1 T-4 — enredo inválido (C-4 error path)', () => {
  it('enredo_invalido_retorna_erro: Ollama fake JSON sem "cenas" → 422 com `erro` + `sugestao`', async () => {
    definir_config(inst!.banco, 'ollama_modelo', 'modelo-erro')
    const res_proj = await fetch(`${base}/api/projetos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ titulo: 'Projeto Erro', canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
    })
    expect(res_proj.status).toBe(201)
    const { projeto } = (await res_proj.json()) as { projeto: { id: string } }

    // projetos-e-cast · D-7 · A rota enfileira (202); a falha fica no job (mensagem + sugestão).
    const { job } = await gerar_enredo_e_aguardar(inst!, projeto.id)
    expect(job.status, 'erro de validação deixa o job em erro').toBe('erro')
    const corpo = { erro: job.mensagem ?? '', sugestao: job.sugestao ?? '' }
    expect(corpo.erro).toBeTruthy()
    expect(corpo.erro).not.toBe('')
    expect(corpo.sugestao).toBeTruthy()
    expect(corpo.sugestao).not.toBe('')
  })

  it('eroro_enredo_404: projeto inexistente → 422 ou 404 com mensagem', async () => {
    const res = await fetch(`${base}/api/projetos/id-inexistente-xyz/gerar-enredo`, { method: 'POST' })
    // ErroOperacional → 422 (projeto não encontrado)
    expect([422, 404]).toContain(res.status)
  })
})
