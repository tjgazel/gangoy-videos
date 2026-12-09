// documento-por-paginas · 1.1 · Migration 020: `documento_paginas`, colunas de página e backfill (D3).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { aplicar_migracoes } from '../../../backend/nucleo/banco'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
let dir: string
let dir_mig: string
let banco: DatabaseSync

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig020-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '020')) cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

const colunas = (tabela: string): string[] =>
  (banco.prepare(`PRAGMA table_info(${tabela})`).all() as { name: string }[]).map((c) => c.name)

describe('migration 020_documento_paginas', () => {
  it('cria a tabela documento_paginas e as colunas de página, com backfill para projetos com documento', () => {
    aplicar_migracoes(banco, dir_mig)
    banco
      .prepare('INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em, documento_historia) VALUES (?, ?, ?, 1, 1, ?)')
      .run('com', 'Com documento', 'm', 'Era uma vez.')
    banco.prepare('INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES (?, ?, ?, 1, 1)').run('sem', 'Sem', 'm')
    banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('com', 1, 'a', 'b')").run()

    cpSync(path.join(MIGRATIONS, '020_documento_paginas.sql'), path.join(dir_mig, '020_documento_paginas.sql'))
    expect(aplicar_migracoes(banco, dir_mig)).toBe(1)

    expect(colunas('documento_paginas')).toEqual(['projeto_id', 'numero', 'rotulo', 'texto'])
    expect(colunas('projetos')).toEqual(
      expect.arrayContaining(['documento_paginas_total', 'documento_pagina_inicio', 'documento_pagina_fim', 'seguir_documento']),
    )
    expect(colunas('episodios')).toEqual(expect.arrayContaining(['pagina_inicio', 'pagina_fim']))

    const paginas = banco
      .prepare('SELECT numero, rotulo, texto FROM documento_paginas WHERE projeto_id = ?')
      .all('com') as { numero: number; rotulo: string | null; texto: string }[]
    expect(paginas).toEqual([{ numero: 1, rotulo: null, texto: 'Era uma vez.' }])

    const com = banco
      .prepare('SELECT documento_paginas_total, documento_pagina_inicio, documento_pagina_fim, seguir_documento FROM projetos WHERE id = ?')
      .get('com')
    expect(com).toEqual({ documento_paginas_total: 1, documento_pagina_inicio: 1, documento_pagina_fim: 1, seguir_documento: 1 })

    const sem = banco
      .prepare('SELECT documento_paginas_total, documento_pagina_inicio, documento_pagina_fim, seguir_documento FROM projetos WHERE id = ?')
      .get('sem')
    expect(sem).toEqual({ documento_paginas_total: null, documento_pagina_inicio: null, documento_pagina_fim: null, seguir_documento: 1 })
    expect(
      (banco.prepare('SELECT COUNT(*) AS n FROM documento_paginas WHERE projeto_id = ?').get('sem') as { n: number }).n,
    ).toBe(0)

    const ep = banco.prepare('SELECT pagina_inicio, pagina_fim FROM episodios WHERE projeto_id = ?').get('com')
    expect(ep).toEqual({ pagina_inicio: null, pagina_fim: null })
  })
})
