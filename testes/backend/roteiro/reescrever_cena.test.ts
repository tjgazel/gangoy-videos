// episodio-editavel · 2.1 · Reescrita da fala de uma cena por instrução (sugestão, sem mudar a cena).
// Ollama fake em servidor HTTP; o job é drenado pelo executor.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { listar_cenas } from '../../../backend/roteiro/enredo'
import { definir_modelo_de_teste, projeto_de_teste } from '../../apoio/auxiliar_enredo'
import { definir_config } from '../../../backend/nucleo/banco'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'

let ollama: Server
let url_ollama: string
const recebidos: string[] = []
type RespostaFake = object | ((corpo: string) => object)
let resposta_fake: RespostaFake = { ok: true, texto_fala: 'Fala curta.' }
let dir_app: string
let inst: InstanciaServidor
let base: string
let projeto_id: string

beforeAll(async () => {
  ollama = http.createServer((req, res) => {
    let body = ''
    req.on('data', (c: string) => { body += c })
    req.on('end', () => {
      recebidos.push(body)
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ message: { role: 'assistant', content: JSON.stringify(typeof resposta_fake === 'function' ? resposta_fake(body) : resposta_fake) } }))
    })
  })
  await new Promise<void>((r) => ollama.listen(0, '127.0.0.1', r))
  url_ollama = `http://127.0.0.1:${(ollama.address() as AddressInfo).port}`
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-reescrever-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir_app, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama,
    deps_voz: {},
  })
  definir_modelo_de_teste(inst.banco)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  projeto_id = projeto_de_teste(inst.banco)
  const ins = inst.banco.prepare(
    'INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
  ins.run('c1', projeto_id, 1, 'Cena um', 'Uma fala bem longa e cheia de rodeios.', 'narrador', 's1', Date.now())
  ins.run('c2', projeto_id, 2, 'Cena dois', 'Segunda fala.', 'narrador', 's2', Date.now())
  ins.run('c3', projeto_id, 3, 'Lia na praia', 'Terceira fala.', 'narrador', 's3', Date.now())
  inst.banco.prepare("UPDATE cenas SET prompt_visual = 'woman on a beach', presentes = '[\"Lia\"]' WHERE id = 'c3'").run()
  inst.banco
    .prepare("INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, criado_em) VALUES ('p-lia', ?, 'Lia', 'cabelo curto castanho', 'sl', 1)")
    .run(projeto_id)
})

afterAll(async () => {
  await inst?.parar()
  ollama?.closeAllConnections()
  ollama?.close()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* já removido */ }
})

const url = (ordem: number, sufixo: string) => `${base}/api/projetos/${projeto_id}/cenas/${ordem}/${sufixo}`
const post = (ordem: number, corpo: unknown) =>
  fetch(url(ordem, 'reescrever'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })

describe('episodio-editavel 2.1 — reescrever a fala', () => {
  it('sugestão ausente: GET 404; alvo inválido: 400', async () => {
    expect((await fetch(url(1, 'sugestao?alvo=fala'))).status).toBe(404)
    expect((await fetch(url(1, 'sugestao?alvo=x'))).status).toBe(400)
  })

  it('instrução ausente, vazia ou com 1.001 caracteres: 400 e nenhum job', async () => {
    expect((await post(1, { alvo: 'fala' })).status).toBe(400)
    expect((await post(1, { alvo: 'fala', instrucao: '   ' })).status).toBe(400)
    expect((await post(1, { alvo: 'fala', instrucao: 'a'.repeat(1001) })).status).toBe(400)
    expect((await post(1, { alvo: 'video', instrucao: 'x' })).status).toBe(400)
    expect(listar_jobs(inst.banco).filter((j) => j.nome === 'reescrever_cena')).toHaveLength(0)
  })

  it('404 para cena inexistente', async () => {
    expect((await post(9, { alvo: 'fala', instrucao: 'mais curta' })).status).toBe(404)
  })

  it('"mais curta": job conclui, sugestão traz o texto do fake e a cena não muda; DELETE remove', async () => {
    const res = await post(1, { alvo: 'fala', instrucao: 'mais curta' })
    expect(res.status).toBe(202)
    const { jobs } = (await res.json()) as { jobs: Array<{ id: string; referencia: string }> }
    expect(jobs[0].referencia).toBe(`cena:${projeto_id}:cena_1:fala`)
    expect((await inst.executor.aguardar(jobs[0].id)).status).toBe('concluido')

    const corpo = recebidos[recebidos.length - 1]
    expect(corpo).toContain('mais curta')
    expect(corpo).toContain('Uma fala bem longa e cheia de rodeios.')

    const g = await fetch(url(1, 'sugestao?alvo=fala'))
    expect(g.status).toBe(200)
    const { sugestao } = (await g.json()) as { sugestao: { alvo: string; texto_fala: string; antes: string; criado_em: number } }
    expect(sugestao.alvo).toBe('fala')
    expect(sugestao.texto_fala).toBe('Fala curta.')
    expect(sugestao.antes).toBe('Uma fala bem longa e cheia de rodeios.')
    expect(typeof sugestao.criado_em).toBe('number')
    expect(listar_cenas(inst.banco, projeto_id)[0].texto_fala).toBe('Uma fala bem longa e cheia de rodeios.')

    expect((await fetch(url(1, 'sugestao?alvo=fala'), { method: 'DELETE' })).status).toBe(204)
    expect((await fetch(url(1, 'sugestao?alvo=fala'))).status).toBe(404)
  })
})

type SugestaoImagem = {
  prompt_visual: string; prompt_visual_pt?: string; antes: string | null
  ficha?: { personagem_id: string; nome: string; descricao_visual: string; descricao_visual_en?: string; antes: string }
}

async function reescrever_imagem(resposta: RespostaFake, instrucao: string): Promise<SugestaoImagem> {
  resposta_fake = resposta
  const res = await post(3, { alvo: 'imagem', instrucao })
  expect(res.status).toBe(202)
  const { jobs } = (await res.json()) as { jobs: Array<{ id: string }> }
  expect((await inst.executor.aguardar(jobs[0].id)).status).toBe('concluido')
  const g = await fetch(url(3, 'sugestao?alvo=imagem'))
  expect(g.status).toBe(200)
  return ((await g.json()) as { sugestao: SugestaoImagem }).sugestao
}

describe('episodio-editavel 2.2 — reescrever a imagem', () => {
  it('Imagem com correção de ficha: sugere prompt e ficha da Lia sem alterar o cadastro', async () => {
    const s = await reescrever_imagem(
      { ok: true, prompt_visual: 'woman with long hair on a beach', ficha: { nome: ' lia ', descricao_visual: 'cabelo longo castanho' } },
      'a Lia tem cabelo longo',
    )
    expect(s.prompt_visual).toBe('woman with long hair on a beach')
    expect(s.antes).toBe('woman on a beach')
    expect(s.ficha).toEqual({ personagem_id: 'p-lia', nome: 'Lia', descricao_visual: 'cabelo longo castanho', antes: 'cabelo curto castanho' })
    const lia = inst.banco.prepare("SELECT descricao_visual FROM personagens WHERE id = 'p-lia'").get() as { descricao_visual: string }
    expect(lia.descricao_visual).toBe('cabelo curto castanho')
    const corpo = recebidos[recebidos.length - 1]
    expect(corpo).toContain('cabelo curto castanho')
    expect(corpo).toContain('prompt_visual_pt')
    expect(corpo).toMatch(/English|inglês/)
    expect(listar_cenas(inst.banco, projeto_id)[2].prompt_visual).toBe('woman on a beach')
  })

  it('Ficha proposta nos dois idiomas: o lado inglês em português é traduzido e prompt_visual_pt é preservado', async () => {
    const s = await reescrever_imagem(
      (corpo) => corpo.includes('Traduza fielmente')
        ? { ok: true, texto: 'long red cape' }
        : {
          ok: true, prompt_visual: 'woman in a red cape on a beach', prompt_visual_pt: 'mulher de capa vermelha numa praia',
          ficha: { nome: 'Lia', descricao_visual: 'capa vermelha longa', descricao_visual_en: 'capa vermelha longa com pele' },
        },
      'a Lia usa capa',
    )
    expect(s.prompt_visual).toBe('woman in a red cape on a beach')
    expect(s.prompt_visual_pt).toBe('mulher de capa vermelha numa praia')
    expect(s.ficha?.descricao_visual).toBe('capa vermelha longa')
    expect(s.ficha?.descricao_visual_en).toBe('long red cape')
  })

  it('Ficha de quem não está na cena: descartada', async () => {
    const s = await reescrever_imagem(
      { ok: true, prompt_visual: 'woman on a beach at dusk', ficha: { nome: 'Tomás', descricao_visual: 'barba' } },
      'mais escuro',
    )
    expect(s.prompt_visual).toBe('woman on a beach at dusk')
    expect(s.ficha).toBeUndefined()
  })

  it('ficha null: sugestão sem ficha', async () => {
    const s = await reescrever_imagem({ ok: true, prompt_visual: 'woman on a beach, wide shot', ficha: null }, 'plano aberto')
    expect(s.ficha).toBeUndefined()
    expect(s.prompt_visual).toBe('woman on a beach, wide shot')
  })
})

describe('modelo-padrao 2.4 — a reescrita usa o modelo do sistema', () => {
  afterEach(() => definir_modelo_de_teste(inst.banco))

  it('fala e imagem pedem o modelo do sistema, não o do projeto', async () => {
    definir_config(inst.banco, 'ollama_modelo', 'modelo-do-sistema')
    recebidos.length = 0
    resposta_fake = { ok: true, texto_fala: 'Fala curta.' }
    for (const alvo of ['fala', 'imagem'] as const) {
      resposta_fake = alvo === 'fala' ? { ok: true, texto_fala: 'Fala curta.' } : { ok: true, prompt_visual: 'woman on a beach, wide shot', ficha: null }
      const res = await post(3, { alvo, instrucao: 'mudar' })
      const { jobs } = (await res.json()) as { jobs: Array<{ id: string }> }
      expect((await inst.executor.aguardar(jobs[0].id)).status).toBe('concluido')
    }
    expect(recebidos.length).toBeGreaterThanOrEqual(2)
    expect(new Set(recebidos.map((b) => (JSON.parse(b) as { model: string }).model))).toEqual(new Set(['modelo-do-sistema']))
  })

  it('sem modelo gravado: fala e imagem terminam em erro com a sugestão e nenhum pedido sai', async () => {
    definir_config(inst.banco, 'ollama_modelo', '')
    recebidos.length = 0
    for (const alvo of ['fala', 'imagem'] as const) {
      const { jobs } = (await (await post(3, { alvo, instrucao: 'mudar' })).json()) as { jobs: Array<{ id: string }> }
      const job = await inst.executor.aguardar(jobs[0].id)
      expect(job.status).toBe('erro')
      expect(job).toMatchObject({ mensagem: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA })
    }
    expect(recebidos).toHaveLength(0)
  })
})
