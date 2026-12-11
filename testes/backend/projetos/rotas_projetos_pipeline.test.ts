// estudio-shell-ui · 5.4 · GET /api/projetos/:id/pipeline.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { esquema_pipeline } from '../../../compartilhado/contratos/pipeline'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { canal_padrao } from '../../apoio/canal_padrao'

let inst: InstanciaServidor
let dir: string
let base: string

async function pedir(rota: string, metodo = 'GET', corpo?: unknown) {
  const r = await fetch(`${base}${rota}`, {
    method: metodo,
    headers: { 'content-type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  return { status: r.status, json: (await r.json()) as any }
}

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-pipeline-'))
  inst = criar_servidor(path.join(dir, 'gangoy.sqlite'), 0, fonte_sistema)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterAll(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

describe('GET /api/projetos/:id/pipeline', () => {
  it('devolve etapas válidas', async () => {
    const criado = await pedir('/api/projetos', 'POST', { titulo: 'Pipe', num_cenas: 2, canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' })
    expect(criado.status).toBe(201)
    const r = await pedir(`/api/projetos/${criado.json.projeto.id}/pipeline`)
    expect(r.status).toBe(200)
    const pipeline = esquema_pipeline.parse(r.json)
    expect(pipeline.etapas).toHaveLength(6)
    expect(pipeline.etapas[0]).toMatchObject({ id: 'roteiro', estado: 'pendente' })
    expect(pipeline.etapas[1].motivo).toBe('Gere o roteiro primeiro.')
  })

  it('id inexistente responde 404', async () => {
    const r = await pedir('/api/projetos/nao-existe/pipeline')
    expect(r.status).toBe(404)
    expect(r.json).toMatchObject({ erro: 'Projeto não encontrado.' })
  })
})
