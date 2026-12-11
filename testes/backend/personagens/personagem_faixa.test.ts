// vozes-por-idade · 1.3 · Faixa etária na ficha e na API.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { esquema_personagem as esquema_resposta } from '../../../compartilhado/contratos/personagem'
import { canal_padrao } from '../../apoio/canal_padrao'

let dir_app: string
let inst: InstanciaServidor | null
let base: string
let projeto_id: string

beforeAll(async () => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-faixa-'))
  inst = criar_servidor(path.join(dir_app, 'gangoy.sqlite'), 0)
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: 'Projeto faixa', canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
  })
  projeto_id = ((await res.json()) as { projeto: { id: string } }).projeto.id
})

afterAll(() => {
  void inst?.parar()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* ok */ }
})

function postar(corpo: unknown): Promise<Response> {
  return fetch(`${base}/api/projetos/${projeto_id}/personagens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
}

function editar(id: string, corpo: unknown): Promise<Response> {
  return fetch(`${base}/api/personagens/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
}

type Ficha = Record<string, unknown> & { id: string }

describe('vozes-por-idade 1.3', () => {
  it('Fichas existentes sem faixa: faixa nula e voz intacta', async () => {
    const res = await postar({ nome: 'Sem faixa', genero: 'masculino', voz: 'am_sem' })
    expect(res.status).toBe(201)
    const { personagem } = (await res.json()) as { personagem: Ficha }
    expect(personagem.faixa_etaria).toBeNull()
    expect(personagem.voz).toBe('am_sem')
    const lista = (await (await fetch(`${base}/api/projetos/${projeto_id}/personagens`)).json()) as { personagens: Ficha[] }
    const achado = lista.personagens.find((p) => p.id === personagem.id)
    expect(achado?.faixa_etaria).toBeNull()
    expect(achado?.voz).toBe('am_sem')
    expect(esquema_resposta.safeParse(achado).success).toBe(true)
  })

  it('Editar a faixa: devolve a faixa nova e mantém a voz', async () => {
    const { personagem } = (await (await postar({ nome: 'Léo', genero: 'masculino', voz: 'am_adam' })).json()) as { personagem: Ficha }
    const res = await editar(personagem.id, { faixa_etaria: 'crianca' })
    expect(res.status).toBe(200)
    const editado = ((await res.json()) as { personagem: Ficha }).personagem
    expect(editado.faixa_etaria).toBe('crianca')
    expect(editado.voz).toBe('am_adam')
    expect(esquema_resposta.safeParse(editado).success).toBe(true)
    const limpo = ((await (await editar(personagem.id, { faixa_etaria: null })).json()) as { personagem: Ficha }).personagem
    expect(limpo.faixa_etaria).toBeNull()
  })

  it('Criar com faixa grava a faixa', async () => {
    const res = await postar({ nome: 'Vovó', genero: 'feminino', faixa_etaria: 'idoso' })
    expect(res.status).toBe(201)
    expect(((await res.json()) as { personagem: Ficha }).personagem.faixa_etaria).toBe('idoso')
  })

  it('Objeto e cenário ignoram a faixa (criação e edição)', async () => {
    const criado = ((await (await postar({ nome: 'Bola', tipo: 'objeto', faixa_etaria: 'crianca' })).json()) as { personagem: Ficha }).personagem
    expect(criado.faixa_etaria).toBeNull()
    const cen = ((await (await postar({ nome: 'Praça', tipo: 'cenario' })).json()) as { personagem: Ficha }).personagem
    const editado = ((await (await editar(cen.id, { faixa_etaria: 'idoso' })).json()) as { personagem: Ficha }).personagem
    expect(editado.faixa_etaria).toBeNull()
  })

  it('Valor inválido devolve 400', async () => {
    expect((await postar({ nome: 'Zé', faixa_etaria: 'bebe' })).status).toBe(400)
    const { personagem } = (await (await postar({ nome: 'Ana' })).json()) as { personagem: Ficha }
    expect((await editar(personagem.id, { faixa_etaria: 'bebe' })).status).toBe(400)
  })
})
