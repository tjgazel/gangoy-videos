// documento-por-paginas · 1.4 · Rota do documento (spec documento-historia): upload cru, recorte por páginas e DELETE.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { LIMITE_DOCUMENTO } from '../../../backend/documento/documento'
import { montar_pdf, texto_pagina } from '../../apoio/montar_pdf'
import { canal_padrao } from '../../apoio/canal_padrao'

// O limite do recorte é trocado por um mock do módulo (evita gerar 1 milhão de caracteres).
const limites = vi.hoisted(() => ({ recorte: 1_000_000 }))
vi.mock('../../../backend/documento/documento', async (original) => {
  const real = await original<typeof import('../../../backend/documento/documento')>()
  return {
    ...real,
    get LIMITE_RECORTE() {
      return limites.recorte
    },
  }
})

const TOKEN = 'token-de-teste'
let dir: string
let inst: InstanciaServidor
let base: string
let id: string

beforeEach(async () => {
  limites.recorte = 1_000_000
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-doc-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    seguranca: { token: TOKEN, origens: [] },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Gangoy-Token': TOKEN },
    body: JSON.stringify({ titulo: 'Projeto Documento', num_cenas: 2, canal_id: await canal_padrao(base, { 'X-Gangoy-Token': TOKEN }), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status).toBe(201)
  id = ((await res.json()) as { projeto: { id: string } }).projeto.id
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

function enviar(
  proj: string,
  nome: string | null,
  corpo: Uint8Array | string,
  token: string | null = TOKEN,
  intervalo: { inicio?: string; fim?: string } = {},
): Promise<Response> {
  const q = new URLSearchParams()
  if (nome !== null) q.set('nome', nome)
  if (intervalo.inicio !== undefined) q.set('pagina_inicio', intervalo.inicio)
  if (intervalo.fim !== undefined) q.set('pagina_fim', intervalo.fim)
  const query = q.size ? `?${q}` : ''
  const headers: Record<string, string> = { 'Content-Type': 'application/octet-stream' }
  if (token) headers['X-Gangoy-Token'] = token
  return fetch(`${base}/api/projetos/${proj}/documento${query}`, { method: 'POST', headers, body: corpo as never })
}

interface Estado {
  documento_historia: string | null
  documento_nome: string | null
  documento_paginas_total: number | null
  documento_pagina_inicio: number | null
  documento_pagina_fim: number | null
}

const VAZIO: Estado = {
  documento_historia: null,
  documento_nome: null,
  documento_paginas_total: null,
  documento_pagina_inicio: null,
  documento_pagina_fim: null,
}

function colunas(): Estado {
  return inst.banco
    .prepare(
      'SELECT documento_historia, documento_nome, documento_paginas_total, documento_pagina_inicio, documento_pagina_fim FROM projetos WHERE id = ?',
    )
    .get(id) as never
}

function paginas_gravadas(): number {
  return (inst.banco.prepare('SELECT COUNT(*) AS n FROM documento_paginas WHERE projeto_id = ?').get(id) as { n: number }).n
}

const pdf5 = () => montar_pdf(['p1', 'p2', 'p3', 'p4', 'p5'].map(texto_pagina))

describe('documento-por-paginas 1.4 — rota do documento', () => {
  it('md → 200, 1 página, banco com texto, nome e intervalo', async () => {
    const res = await enviar(id, 'historia.md', '# Título\r\n\r\nO gato   curioso.')
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as Record<string, unknown>
    const c = colunas()
    expect(c.documento_historia).toBe('# Título\n\nO gato curioso.')
    expect(corpo).toEqual({ nome: 'historia.md', caracteres: c.documento_historia!.length, paginas: 1, pagina_inicio: 1, pagina_fim: 1 })
    expect(c).toMatchObject({ documento_nome: 'historia.md', documento_paginas_total: 1, documento_pagina_inicio: 1, documento_pagina_fim: 1 })
    expect(paginas_gravadas()).toBe(1)
  })

  it('query vazia conta como ausente', async () => {
    const res = await enviar(id, 'a.md', 'texto', TOKEN, { inicio: '', fim: '' })
    expect(res.status).toBe(200)
    expect(colunas()).toMatchObject({ documento_pagina_inicio: 1, documento_pagina_fim: 1 })
  })

  it('pdf com texto → 200 e as páginas gravadas', async () => {
    const bytes = readFileSync(path.join(__dirname, '..', '..', 'apoio', 'historia.pdf'))
    const res = await enviar(id, 'historia.pdf', bytes)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { paginas: number; pagina_inicio: number; pagina_fim: number }
    expect(colunas().documento_historia).toContain('gato curioso')
    expect(corpo.pagina_inicio).toBe(1)
    expect(corpo.pagina_fim).toBe(corpo.paginas)
    expect(paginas_gravadas()).toBe(corpo.paginas)
  })

  it('3 páginas gravadas para um PDF de 3 páginas', async () => {
    const res = await enviar(id, 'a.pdf', montar_pdf(['a', 'b', 'c'].map(texto_pagina)))
    expect(res.status).toBe(200)
    expect(((await res.json()) as { paginas: number }).paginas).toBe(3)
    expect(paginas_gravadas()).toBe(3)
  })

  it('só as páginas pedidas (2..4) viram o recorte, mas as 5 são gravadas', async () => {
    const res = await enviar(id, 'a.pdf', pdf5(), TOKEN, { inicio: '2', fim: '4' })
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as Record<string, unknown>
    expect(colunas().documento_historia).toBe('p2\n\np3\n\np4')
    expect(corpo).toEqual({ nome: 'a.pdf', caracteres: 10, paginas: 5, pagina_inicio: 2, pagina_fim: 4 })
    expect(colunas()).toMatchObject({ documento_paginas_total: 5, documento_pagina_inicio: 2, documento_pagina_fim: 4 })
    expect(paginas_gravadas()).toBe(5)
  })

  it('novo upload substitui as páginas antigas', async () => {
    await enviar(id, 'a.pdf', pdf5())
    await enviar(id, 'b.md', 'novo')
    expect(paginas_gravadas()).toBe(1)
    expect(colunas()).toMatchObject({ documento_historia: 'novo', documento_nome: 'b.md', documento_paginas_total: 1 })
  })

  describe('recusas deixam o documento anterior intacto', () => {
    let antes: Estado
    beforeEach(async () => {
      expect((await enviar(id, 'a.txt', 'texto antigo')).status).toBe(200)
      antes = colunas()
    })
    const intacto = () => {
      expect(colunas()).toEqual(antes)
      expect(paginas_gravadas()).toBe(1)
    }

    it('docx → 422 com sugestão', async () => {
      const res = await enviar(id, 'b.docx', 'qualquer')
      expect(res.status).toBe(422)
      expect(((await res.json()) as { sugestao: string }).sugestao).toBeTruthy()
      intacto()
    })

    it('.txt acima de LIMITE_DOCUMENTO → 422', async () => {
      const res = await enviar(id, 'grande.txt', 'a'.repeat(LIMITE_DOCUMENTO + 1))
      expect(res.status).toBe(422)
      intacto()
    })

    it('PDF sem texto → 422', async () => {
      const res = await enviar(id, 'imagem.pdf', montar_pdf('100 100 200 200 re f'))
      expect(res.status).toBe(422)
      intacto()
    })

    it('recorte acima do limite → 422', async () => {
      limites.recorte = 10
      const res = await enviar(id, 'b.txt', 'a'.repeat(11))
      expect(res.status).toBe(422)
      intacto()
    })

    it('intervalo inválido: fim 9, início 4 > fim 2 e .md com início 2 → 422', async () => {
      const r1 = await enviar(id, 'a.pdf', pdf5(), TOKEN, { fim: '9' })
      const r2 = await enviar(id, 'a.pdf', pdf5(), TOKEN, { inicio: '4', fim: '2' })
      const r3 = await enviar(id, 'a.md', 'texto', TOKEN, { inicio: '2' })
      for (const r of [r1, r2, r3]) expect(r.status).toBe(422)
      expect(((await r1.json()) as { erro: string }).erro).toContain('5 páginas')
      expect(((await r2.json()) as { erro: string }).erro).toContain('5 páginas')
      intacto()
    })
  })

  it('sem o parâmetro nome → 400', async () => {
    expect((await enviar(id, null, 'texto')).status).toBe(400)
  })

  it('projeto inexistente → 404 no formato padrão', async () => {
    const res = await enviar('nao-existe', 'a.txt', 'texto')
    expect(res.status).toBe(404)
    expect(((await res.json()) as { erro: string }).erro).toBeTruthy()
  })

  it('DELETE → 200, colunas nulas e páginas apagadas', async () => {
    await enviar(id, 'a.pdf', pdf5(), TOKEN, { inicio: '2', fim: '3' })
    const res = await fetch(`${base}/api/projetos/${id}/documento`, { method: 'DELETE', headers: { 'X-Gangoy-Token': TOKEN } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(colunas()).toEqual(VAZIO)
    expect(paginas_gravadas()).toBe(0)
  })

  it('DELETE de projeto inexistente → 404', async () => {
    const res = await fetch(`${base}/api/projetos/nao-existe/documento`, { method: 'DELETE', headers: { 'X-Gangoy-Token': TOKEN } })
    expect(res.status).toBe(404)
  })

  it('corpo acima de 50 MB → 413 no formato padrão', async () => {
    const res = await enviar(id, 'a.txt', new Uint8Array(50 * 1024 * 1024 + 1))
    expect(res.status).toBe(413)
    expect(((await res.json()) as { erro: string }).erro).toBeTruthy()
  })

  it('sem token → 401 e nada gravado', async () => {
    const res = await enviar(id, 'a.txt', 'texto', null)
    expect(res.status).toBe(401)
    expect(colunas()).toEqual(VAZIO)
  })
})
