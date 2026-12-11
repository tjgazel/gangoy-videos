// formatos · 2.1 · Série com cópia do formato: criação, PUT com `formato` ou `recarregar_formato_id`, sem `max_min_episodio`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import type { FormatoDaSerie } from '../../../compartilhado/contratos/formato'
import { canal_padrao } from '../../apoio/canal_padrao'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

type ProjetoJson = { id: string; formato: FormatoDaSerie; formato_origem_id: string | null; num_cenas: number; [k: string]: unknown }

let dir: string
let inst: InstanciaServidor | null = null
let base: string
let caminho_banco: string
const corpo = { titulo: 'Série formato', num_cenas: 2 }

async function enviar(metodo: 'POST' | 'PUT', url: string, dados: object): Promise<Response> {
  return fetch(`${base}${url}`, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) })
}

async function criar(extra: object = {}): Promise<Response> {
  return enviar('POST', '/api/projetos', { ...corpo, canal_id: await canal_padrao(base), ...extra })
}

async function criar_ok(formato_id = 'pronto:ficcao'): Promise<ProjetoJson> {
  const res = await criar({ formato_id })
  expect(res.status).toBe(201)
  return ((await res.json()) as { projeto: ProjetoJson }).projeto
}

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-fmt-'))
  caminho_banco = path.join(dir, 'gangoy.sqlite')
  inst = criar_servidor({ caminho_banco, porta: 0, fonte_recursos: fonte_sem_gpu })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterEach(async () => {
  await inst?.parar()
  inst = null
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

describe('criação com formato', () => {
  it('copia dados e origem do pronto e grava formato_origem_id', async () => {
    const p = await criar_ok('pronto:documental')
    expect(p.formato.dados.falas).toBe('so_narrador')
    expect(p.formato.dados.forma.duracao_min).toBe(8)
    expect(p.formato_origem_id).toBe('pronto:documental')
    expect(Object.values(p.formato.origem_campos).every((o) => o === 'pronto')).toBe(true)
    expect(p).not.toHaveProperty('max_min_episodio')
  })

  it('copia um formato da biblioteca', async () => {
    const f = (await (await enviar('POST', '/api/formatos/pronto:lista/duplicar', {})).json()) as { formato: { id: string } }
    const p = await criar_ok(f.formato.id)
    expect(p.formato_origem_id).toBe(f.formato.id)
    expect(p.formato.dados.corpo.tipo).toBe('lista')
  })

  it('sem formato_id responde 400; formato inexistente, 404 e nada é criado', async () => {
    expect((await criar()).status).toBe(400)
    const res = await criar({ formato_id: 'nao-existe' })
    expect(res.status).toBe(404)
    const lista = (await (await fetch(`${base}/api/projetos`)).json()) as { projetos: unknown[] }
    expect(lista.projetos).toHaveLength(0)
  })

  it('rejeita max_min_episodio e modelo; num_cenas sem teto', async () => {
    expect((await criar({ formato_id: 'pronto:ficcao', max_min_episodio: 5 })).status).toBe(400)
    expect((await criar({ formato_id: 'pronto:ficcao', modelo: 'x' })).status).toBe(400)
    expect((await criar({ formato_id: 'pronto:ficcao', num_cenas: 45 })).status).toBe(201)
  })
})

describe('PUT com formato', () => {
  it('editar a cópia muda só a série e marca a origem como voce', async () => {
    const p = await criar_ok()
    const dados = structuredClone(p.formato.dados)
    dados.forma.ppm = 170
    const res = await enviar('PUT', `/api/projetos/${p.id}`, { ...corpo, formato: dados })
    expect(res.status).toBe(200)
    const novo = ((await res.json()) as { projeto: ProjetoJson }).projeto
    expect(novo.formato.dados.forma.ppm).toBe(170)
    expect(novo.formato.origem_campos['forma.ppm']).toBe('voce')
    expect(novo.formato.origem_campos['forma.gancho']).toBe('pronto')
    const pronto = (await (await fetch(`${base}/api/formatos`)).json()) as { formatos: { id: string; dados: { forma: { ppm: number } } }[] }
    expect(pronto.formatos.find((f) => f.id === 'pronto:ficcao')?.dados.forma.ppm).not.toBe(170)
  })

  it('recarregar copia outro formato; PUT seguinte sem campo mantém', async () => {
    const p = await criar_ok()
    const r = await enviar('PUT', `/api/projetos/${p.id}`, { ...corpo, recarregar_formato_id: 'pronto:lista' })
    expect(r.status).toBe(200)
    const novo = ((await r.json()) as { projeto: ProjetoJson }).projeto
    expect(novo.formato.dados.corpo.tipo).toBe('lista')
    expect(novo.formato_origem_id).toBe('pronto:lista')
    const r2 = await enviar('PUT', `/api/projetos/${p.id}`, { ...corpo, titulo: 'Outro nome' })
    const mantido = ((await r2.json()) as { projeto: ProjetoJson }).projeto
    expect(mantido.formato).toEqual(novo.formato)
    expect(mantido.formato_origem_id).toBe('pronto:lista')
  })

  it('recarregar formato inexistente responde 404', async () => {
    const p = await criar_ok()
    expect((await enviar('PUT', `/api/projetos/${p.id}`, { ...corpo, recarregar_formato_id: 'x' })).status).toBe(404)
  })

  it('duracao_min 11, ou formato junto com recarregar, responde 400 e não muda a série', async () => {
    const p = await criar_ok()
    const dados = structuredClone(p.formato.dados)
    dados.forma.duracao_min = 11
    const url = `/api/projetos/${p.id}`
    const r1 = await enviar('PUT', url, { ...corpo, formato: dados })
    expect(r1.status).toBe(400)
    expect(typeof ((await r1.json()) as { erro: string }).erro).toBe('string')
    const r2 = await enviar('PUT', url, { ...corpo, formato: p.formato.dados, recarregar_formato_id: 'pronto:lista' })
    expect(r2.status).toBe(400)
    const atual = ((await (await fetch(`${base}${url}`)).json()) as { projeto: ProjetoJson }).projeto
    expect(atual.formato).toEqual(p.formato)
  })

  it('PUT rejeita max_min_episodio', async () => {
    const p = await criar_ok()
    expect((await enviar('PUT', `/api/projetos/${p.id}`, { ...corpo, max_min_episodio: 5 })).status).toBe(400)
  })

  it('apagar o formato de origem zera formato_origem_id e mantém a cópia', async () => {
    const f = (await (await enviar('POST', '/api/formatos/pronto:lista/duplicar', {})).json()) as { formato: { id: string } }
    const p = await criar_ok(f.formato.id)
    await fetch(`${base}/api/formatos/${f.formato.id}`, { method: 'DELETE' })
    const banco = new DatabaseSync(caminho_banco)
    const l = banco.prepare('SELECT formato_origem_id FROM projetos WHERE id = ?').get(p.id) as { formato_origem_id: string | null }
    banco.close()
    expect(l.formato_origem_id).toBeNull()
  })
})
