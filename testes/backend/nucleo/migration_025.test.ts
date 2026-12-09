// episodio-concluido-e-continuacao · Migration 025: `episodios.concluido_em` e `episodios.memoria`.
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
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig025-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '025')) cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('migration 025_episodio_conclusao', () => {
  it('cria concluido_em e memoria, nulas num episódio antigo', () => {
    aplicar_migracoes(banco, dir_mig)
    banco
      .prepare('INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES (?, ?, ?, 1, 1)')
      .run('p1', 'p1', 'm')
    banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p1', 1, 't', 'r')").run()

    cpSync(path.join(MIGRATIONS, '025_episodio_conclusao.sql'), path.join(dir_mig, '025_episodio_conclusao.sql'))
    expect(aplicar_migracoes(banco, dir_mig)).toBe(1)

    const cols = (banco.prepare('PRAGMA table_info(episodios)').all() as { name: string }[]).map((c) => c.name)
    expect(cols).toContain('concluido_em')
    expect(cols).toContain('memoria')
    expect(banco.prepare('SELECT concluido_em, memoria FROM episodios WHERE projeto_id = ?').get('p1')).toEqual({ concluido_em: null, memoria: null })
  })
})
