// documento-por-paginas · 1.4 · D4 · Análise prévia do documento: não grava nada.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { montar_pdf, texto_pagina } from '../../apoio/montar_pdf'

const TOKEN = 'token-de-teste'
let dir: string
let inst: InstanciaServidor
let base: string

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-analise-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    seguranca: { token: TOKEN, origens: [] },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

function analisar(nome: string | null, corpo: Uint8Array | string, token: string | null = TOKEN): Promise<Response> {
  const query = nome === null ? '' : `?nome=${encodeURIComponent(nome)}`
  const headers: Record<string, string> = { 'Content-Type': 'application/octet-stream' }
  if (token) headers['X-Gangoy-Token'] = token
  return fetch(`${base}/api/documentos/analisar${query}`, { method: 'POST', headers, body: corpo as never })
}

function nada_gravado(): void {
  const n = (t: string) => (inst.banco.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n
  expect(n('documento_paginas')).toBe(0)
  expect(n('projetos')).toBe(0)
}

// Rótulos i, ii, 1: páginas 1-2 em romano minúsculo, a partir da 3ª em decimal.
const ROTULOS = '<< /Nums [0 << /S /r >> 2 << /S /D >>] >>'

describe('documento-por-paginas 1.4 — POST /api/documentos/analisar', () => {
  it('PDF de 3 páginas com rótulos i, ii, 1 → numeracao "rotulos"', async () => {
    // Página longa: 6 linhas de 60 caracteres (cabem na largura da página).
    const longo = Array.from({ length: 6 }, (_, i) => `BT /F1 12 Tf 50 ${700 - i * 20} Td (${'x'.repeat(60)}) Tj ET`).join(' ')
    const pdf = montar_pdf([texto_pagina('um'), texto_pagina('dois'), longo], ROTULOS)
    const res = await analisar('a.pdf', pdf)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { inicios: string[]; tamanhos: number[] } & Record<string, unknown>
    expect(corpo).toMatchObject({ nome: 'a.pdf', paginas: 3, numeracao: 'rotulos', rotulos: ['i', 'ii', '1'] })
    expect(corpo.inicios.slice(0, 2)).toEqual(['um', 'dois'])
    expect(corpo.inicios[2]).toHaveLength(200)
    expect(corpo.inicios[2]).toMatch(/^x{60}/)
    expect(corpo.tamanhos.slice(0, 2)).toEqual([2, 4])
    expect(corpo.tamanhos[2]).toBeGreaterThan(200)
    nada_gravado()
  })

  it('PDF sem rótulos → numeracao "posicao" e rotulos null', async () => {
    const res = await analisar('a.pdf', montar_pdf(['a', 'bb', 'ccc'].map(texto_pagina)))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      nome: 'a.pdf',
      paginas: 3,
      numeracao: 'posicao',
      rotulos: null,
      inicios: ['a', 'bb', 'ccc'],
      tamanhos: [1, 2, 3],
    })
    nada_gravado()
  })

  it('.md → 1 página por posição', async () => {
    const res = await analisar('a.md', 'olá')
    expect(await res.json()).toMatchObject({ paginas: 1, numeracao: 'posicao', rotulos: null, tamanhos: [3] })
  })

  it('sem o parâmetro nome → 400', async () => {
    expect((await analisar(null, 'texto')).status).toBe(400)
  })

  it('.docx → 422', async () => {
    expect((await analisar('a.docx', 'x')).status).toBe(422)
  })

  it('corpo acima de 50 MB → 413', async () => {
    expect((await analisar('a.txt', new Uint8Array(50 * 1024 * 1024 + 1))).status).toBe(413)
  })

  it('sem token → 401', async () => {
    expect((await analisar('a.md', 'x', null)).status).toBe(401)
  })
})
