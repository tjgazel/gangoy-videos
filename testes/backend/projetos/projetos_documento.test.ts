// documento-por-paginas · 1.5 e resumo-fiel-documento · 1.2 · `modo_documento`, `nivel_resumo` e os campos de páginas
// na leitura do projeto; o PUT não mexe no documento.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { canal_padrao } from '../../apoio/canal_padrao'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

type ProjetoJson = {
  id: string
  modo_documento: string
  nivel_resumo: string
  documento_nome: string | null
  documento_caracteres: number
  documento_paginas_total: number | null
  documento_pagina_inicio: number | null
  documento_pagina_fim: number | null
  [campo: string]: unknown
}

let dir: string
let caminho_banco: string
let inst: InstanciaServidor | null = null
let base: string

const corpo = { titulo: 'Projeto Doc', num_cenas: 2 }

async function enviar(metodo: 'POST' | 'PUT', url: string, dados: unknown): Promise<Response> {
  if (metodo === 'POST' && url === '/api/projetos') dados = { ...(dados as object), canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }
  return fetch(`${base}${url}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dados),
  })
}

async function criar(extra: object = {}): Promise<ProjetoJson> {
  const res = await enviar('POST', '/api/projetos', { ...corpo, ...extra })
  expect(res.status).toBe(201)
  return ((await res.json()) as { projeto: ProjetoJson }).projeto
}

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-doc-'))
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

describe('modo_documento e nivel_resumo do projeto', () => {
  it('Padrões na criação: nasce resumo/equilibrado; PUT sem os campos mantém; PUT com integral muda', async () => {
    const criado = await criar()
    expect(criado.modo_documento).toBe('resumo')
    expect(criado.nivel_resumo).toBe('equilibrado')
    expect(criado).not.toHaveProperty('seguir_documento')

    const url = `/api/projetos/${criado.id}`
    const r1 = await enviar('PUT', url, corpo)
    expect(r1.status).toBe(200)
    const p1 = ((await r1.json()) as { projeto: ProjetoJson }).projeto
    expect(p1).toMatchObject({ modo_documento: 'resumo', nivel_resumo: 'equilibrado' })

    const r2 = await enviar('PUT', url, { ...corpo, modo_documento: 'integral', nivel_resumo: 'detalhado' })
    expect(r2.status).toBe(200)
    const p2 = ((await r2.json()) as { projeto: ProjetoJson }).projeto
    expect(p2).toMatchObject({ modo_documento: 'integral', nivel_resumo: 'detalhado' })

    const r3 = await enviar('PUT', url, corpo)
    expect(((await r3.json()) as { projeto: ProjetoJson }).projeto).toMatchObject({ modo_documento: 'integral', nivel_resumo: 'detalhado' })
  })

  it('Criação aceita os campos', async () => {
    const criado = await criar({ modo_documento: 'inspiracao', nivel_resumo: 'essencial' })
    expect(criado).toMatchObject({ modo_documento: 'inspiracao', nivel_resumo: 'essencial' })
  })

  it.each([
    ['modo_documento', 'livre'],
    ['nivel_resumo', 'medio'],
  ])('Valor inválido: PUT com %s = %s responde 400 citando o campo', async (campo, valor) => {
    const criado = await criar()
    const res = await enviar('PUT', `/api/projetos/${criado.id}`, { ...corpo, [campo]: valor })
    expect(res.status).toBe(400)
    const erro = (await res.json()) as { erro?: string; problemas?: { campo: string }[] }
    expect(typeof erro.erro).toBe('string')
    expect(erro.problemas?.[0]?.campo).toBe(campo)
  })

  it('Leitura com páginas: GET e listagem trazem os campos de página, sem o texto', async () => {
    const semDoc = await criar({ titulo: 'Sem documento' })
    expect(semDoc.documento_paginas_total).toBeNull()
    expect(semDoc.documento_pagina_inicio).toBeNull()
    expect(semDoc.documento_pagina_fim).toBeNull()

    const criado = await criar()
    const banco = new DatabaseSync(caminho_banco)
    banco.prepare(`UPDATE projetos SET documento_historia = ?, documento_nome = ?,
      documento_paginas_total = 5, documento_pagina_inicio = 2, documento_pagina_fim = 4 WHERE id = ?`)
      .run('Texto do documento', 'historia.txt', criado.id)
    banco.close()

    const res = await fetch(`${base}/api/projetos/${criado.id}`)
    const { projeto } = (await res.json()) as { projeto: ProjetoJson }
    expect(projeto).toMatchObject({
      modo_documento: 'resumo',
      documento_nome: 'historia.txt',
      documento_caracteres: 'Texto do documento'.length,
      documento_paginas_total: 5,
      documento_pagina_inicio: 2,
      documento_pagina_fim: 4,
    })
    expect(projeto).not.toHaveProperty('documento_historia')

    const lista = (await (await fetch(`${base}/api/projetos`)).json()) as { projetos: ProjetoJson[] }
    const na_lista = lista.projetos.find((p) => p.id === criado.id)
    expect(na_lista).toMatchObject({ documento_paginas_total: 5, documento_pagina_inicio: 2, documento_pagina_fim: 4 })
    expect(na_lista).not.toHaveProperty('documento_historia')
  })

  it('PUT preserva o documento: nome, texto e intervalo continuam iguais após um PUT completo', async () => {
    const criado = await criar()
    const banco = new DatabaseSync(caminho_banco)
    banco.prepare(`UPDATE projetos SET documento_historia = ?, documento_nome = ?,
      documento_paginas_total = 5, documento_pagina_inicio = 2, documento_pagina_fim = 4 WHERE id = ?`)
      .run('Era uma vez', 'historia.txt', criado.id)

    const res = await enviar('PUT', `/api/projetos/${criado.id}`, { ...corpo, titulo: 'Outro título', descricao: 'nova' })
    expect(res.status).toBe(200)
    const { projeto } = (await res.json()) as { projeto: ProjetoJson }
    expect(projeto.titulo).toBe('Outro título')
    expect(projeto).toMatchObject({ documento_nome: 'historia.txt', documento_paginas_total: 5, documento_pagina_inicio: 2, documento_pagina_fim: 4 })

    const linha = banco.prepare(`SELECT documento_historia, documento_nome, documento_paginas_total,
      documento_pagina_inicio, documento_pagina_fim FROM projetos WHERE id = ?`).get(criado.id) as Record<string, unknown>
    banco.close()
    expect(linha).toEqual({
      documento_historia: 'Era uma vez',
      documento_nome: 'historia.txt',
      documento_paginas_total: 5,
      documento_pagina_inicio: 2,
      documento_pagina_fim: 4,
    })
  })
})
