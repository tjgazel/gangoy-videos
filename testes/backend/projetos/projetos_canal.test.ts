// estudio-base · 1.5 · Série ligada a um canal (spec projetos: "Série ligada a um canal").
// Servidor real com banco temporário: o POST exige `canal_id` (400 sem, 404 com canal inexistente),
// a leitura traz `canal_id` e `canal_nome`, `?canal=` filtra a lista e o PUT não troca o canal.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { Canal } from '../../../compartilhado/contratos/canal'
import { esquema_projeto_resposta, type ProjetoResposta } from '../../../compartilhado/contratos/projeto'

let dir: string
let inst: InstanciaServidor
let base: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-projetos-canal-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

function req(metodo: string, caminho: string, corpo?: unknown): Promise<Response> {
  return fetch(`${base}${caminho}`, {
    method: metodo,
    headers: corpo === undefined ? {} : { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
}

async function criar_canal(nome: string): Promise<Canal> {
  const res = await req('POST', '/api/canais', { nome })
  expect(res.status).toBe(201)
  return ((await res.json()) as { canal: Canal }).canal
}

async function criar_serie(canal_id: string, titulo: string): Promise<ProjetoResposta> {
  const res = await req('POST', '/api/projetos', { titulo, canal_id, formato_id: 'pronto:ficcao' })
  expect(res.status).toBe(201)
  return ((await res.json()) as { projeto: ProjetoResposta }).projeto
}

describe('série ligada a um canal', () => {
  it('cria a série no canal e devolve canal_id e canal_nome', async () => {
    const canal = await criar_canal('Canal A')
    const projeto = await criar_serie(canal.id, 'Primeira série')
    expect(projeto.canal_id).toBe(canal.id)
    expect(projeto.canal_nome).toBe('Canal A')
    expect(esquema_projeto_resposta.safeParse(projeto).success).toBe(true)

    const lido = await req('GET', `/api/projetos/${projeto.id}`)
    const corpo = (await lido.json()) as { projeto: ProjetoResposta }
    expect(corpo.projeto.canal_id).toBe(canal.id)
    expect(corpo.projeto.canal_nome).toBe('Canal A')
  })

  it('criar sem `modelo` funciona e a resposta não traz `modelo`; criar com `modelo` responde 400 citando o campo', async () => {
    const canal = await criar_canal('Canal M')
    const sem = await criar_serie(canal.id, 'Sem modelo')
    expect(sem).not.toHaveProperty('modelo')
    const lida = await req('GET', `/api/projetos/${sem.id}`)
    expect(((await lida.json()) as { projeto: ProjetoResposta }).projeto).not.toHaveProperty('modelo')
    const res = await req('POST', '/api/projetos', { titulo: 'Com modelo', modelo: 'x', canal_id: canal.id, formato_id: 'pronto:ficcao' })
    expect(res.status).toBe(400)
    expect(JSON.stringify(await res.json())).toContain('modelo')
    const put = await req('PUT', `/api/projetos/${sem.id}`, { titulo: 'Sem modelo', modelo: 'x' })
    expect(put.status).toBe(400)
  })

  it('sem canal_id dá 400 citando canal_id', async () => {
    const res = await req('POST', '/api/projetos', { titulo: 'Sem canal' })
    expect(res.status).toBe(400)
    const corpo = (await res.json()) as { problemas: Array<{ campo: string }> }
    expect(corpo.problemas.map((p) => p.campo)).toContain('canal_id')
  })

  it('com canal inexistente dá 404', async () => {
    const res = await req('POST', '/api/projetos', { titulo: 'Canal fantasma', canal_id: 'nao-existe', formato_id: 'pronto:ficcao' })
    expect(res.status).toBe(404)
  })

  it('?canal= lista só as séries do canal', async () => {
    const a = await criar_canal('Canal A')
    const b = await criar_canal('Canal B')
    await criar_serie(a.id, 'Série A1')
    await criar_serie(a.id, 'Série A2')
    await criar_serie(b.id, 'Série B1')

    const res = await req('GET', `/api/projetos?canal=${a.id}`)
    expect(res.status).toBe(200)
    const { projetos } = (await res.json()) as { projetos: ProjetoResposta[] }
    expect(projetos.map((p) => p.titulo).sort()).toEqual(['Série A1', 'Série A2'])
    expect(projetos.every((p) => p.canal_id === a.id)).toBe(true)

    const todos = (await (await req('GET', '/api/projetos')).json()) as { projetos: ProjetoResposta[] }
    expect(todos.projetos).toHaveLength(3)
  })

  it('o PUT não troca o canal', async () => {
    const a = await criar_canal('Canal A')
    const b = await criar_canal('Canal B')
    const projeto = await criar_serie(a.id, 'Série fixa')

    const res = await req('PUT', `/api/projetos/${projeto.id}`, { titulo: 'Série fixa', canal_id: b.id })
    expect(res.status).toBe(400)

    const ok = await req('PUT', `/api/projetos/${projeto.id}`, { titulo: 'Série renomeada' })
    expect(ok.status).toBe(200)
    const corpo = (await ok.json()) as { projeto: ProjetoResposta }
    expect(corpo.projeto.titulo).toBe('Série renomeada')
    expect(corpo.projeto.canal_id).toBe(a.id)
    expect(corpo.projeto.canal_nome).toBe('Canal A')
  })
})
