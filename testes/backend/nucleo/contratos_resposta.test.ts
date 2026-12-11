// estabilizar-base · D7 · A resposta real das rotas valida contra os contratos
// compartilhados (`compartilhado/contratos`). Campo a mais no backend sem
// contrato quebra este teste (esquemas `.strict()`).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { aguardar_cadeia_enredo, definir_modelo_de_teste, resposta_fake_em_fases } from '../../apoio/auxiliar_enredo'
import {
  esquema_cena,
  esquema_erro,
  esquema_estado_render,
  esquema_estado_voz,
  esquema_job,
  esquema_personagem,
  esquema_projeto_resposta,
} from '../../../compartilhado/contratos'
import { canal_padrao } from '../../apoio/canal_padrao'

// Ollama fake: sempre devolve um enredo de 2 cenas.
function criar_ollama_fake(): Promise<{ server: Server; url: string }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method !== 'POST' || req.url !== '/api/chat') {
        res.writeHead(404)
        res.end()
        return
      }
      // episodios-e-documento · 4.4 · o corpo decide a fase do enredo em cadeia (plano ou cenas).
      let body = ''
      req.on('data', (chunk: string) => { body += chunk })
      req.on('end', () => {
        const resposta = {
          ok: true,
          enredo: 'Enredo de contrato: duas cenas.',
          cenas: [
            { ordem: 1, descricao: 'Cena 1: Ana encontra o mapa', texto_fala: 'Encontrei o mapa!', falante: 'Ana', prompt_visual: 'a quiet scene', duracao_s: 5 },
            { ordem: 2, descricao: 'Cena 2: Atravessam a floresta', texto_fala: 'Vamos atravessar.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5 },
          ],
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ message: { role: 'assistant', content: JSON.stringify(resposta_fake_em_fases(body, resposta)) } }))
      })
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })
    })
  })
}

let dir: string
let inst: InstanciaServidor | null
let ollama: { server: Server; url: string } | null
let base: string
let projeto_id: string

async function pedir(rota: string, metodo = 'GET', corpo?: unknown): Promise<{ status: number; json: any }> {
  const res = await fetch(`${base}${rota}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  return { status: res.status, json: await res.json() }
}

beforeAll(async () => {
  ollama = await criar_ollama_fake()
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-contratos-'))
  inst = criar_servidor(path.join(dir, 'gangoy.sqlite'), 0, fonte_sistema, ollama.url)
  definir_modelo_de_teste(inst.banco)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`

  const p = await pedir('/api/projetos', 'POST', { titulo: 'Contratos', num_cenas: 2, canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' })
  expect(p.status).toBe(201)
  projeto_id = p.json.projeto.id
  expect((await pedir(`/api/projetos/${projeto_id}/personagens`, 'POST', { nome: 'Ana', descricao_visual: 'Garota ruiva' })).status).toBe(201)
  // projetos-e-cast · D-7 · A rota enfileira (202); espera o job do enredo concluir.
  const enredo = await pedir(`/api/projetos/${projeto_id}/gerar-enredo`, 'POST')
  expect(enredo.status).toBe(202)
  expect((await aguardar_cadeia_enredo(inst.executor, inst.banco, projeto_id, enredo.json.jobs[0].id))[0].status).toBe('concluido')
})

afterAll(async () => {
  await inst?.parar()
  ollama?.server.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('contratos de resposta: projeto, personagem, cena e erro', () => {
  it('GET /api/projetos/:id valida em esquema_projeto_resposta', async () => {
    const { status, json } = await pedir(`/api/projetos/${projeto_id}`)
    expect(status).toBe(200)
    const projeto = esquema_projeto_resposta.parse(json.projeto)
    expect(projeto.enredo).toContain('Enredo de contrato')
  })

  it('cada personagem valida em esquema_personagem', async () => {
    const { json } = await pedir(`/api/projetos/${projeto_id}/personagens`)
    expect(json.personagens.length).toBeGreaterThan(0)
    for (const p of json.personagens) esquema_personagem.parse(p)
  })

  it('cada cena valida em esquema_cena', async () => {
    const { json } = await pedir(`/api/projetos/${projeto_id}/cenas`)
    expect(json.cenas).toHaveLength(2)
    for (const c of json.cenas) esquema_cena.parse(c)
  })

  it('o 404 valida em esquema_erro', async () => {
    const { status, json } = await pedir('/api/projetos/inexistente')
    expect(status).toBe(404)
    esquema_erro.parse(json)
  })

  it('campo a mais é rejeitado citando o campo', async () => {
    const { json } = await pedir(`/api/projetos/${projeto_id}`)
    const resultado = esquema_projeto_resposta.safeParse({ ...json.projeto, x: 1 })
    expect(resultado.success).toBe(false)
    expect(JSON.stringify(resultado.error?.issues)).toContain('"x"')
  })
})

describe('contratos de resposta: estado de render, estado de voz e jobs', () => {
  it('GET /api/projetos/:id/estado-render valida em esquema_estado_render', async () => {
    const { status, json } = await pedir(`/api/projetos/${projeto_id}/estado-render`)
    expect(status).toBe(200)
    const estado = esquema_estado_render.parse(json)
    expect(estado.cenas).toHaveLength(2)
  })

  it('GET /api/voz/:id/estado valida em esquema_estado_voz', async () => {
    const { status, json } = await pedir(`/api/voz/${projeto_id}/estado`)
    expect(status).toBe(200)
    const estado = esquema_estado_voz.parse(json)
    expect(estado.cenas).toHaveLength(2)
  })

  it('cada item de GET /api/jobs valida em esquema_job', async () => {
    const { json } = await pedir('/api/jobs')
    expect(json.jobs.length).toBeGreaterThan(0)
    for (const j of json.jobs) esquema_job.parse(j)
  })

  it('campo a mais em job é rejeitado', () => {
    const resultado = esquema_job.safeParse({
      id: 'a', nome: 'n', gpu: null, prioridade: 'batch', status: 'erro',
      mensagem: null, sugestao: null, referencia: null, criado_em: 1, x: 1,
    })
    expect(resultado.success).toBe(false)
  })
})
