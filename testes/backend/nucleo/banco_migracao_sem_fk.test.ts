// episodios-e-documento · 1.1 · Migration com a marca `-- gangoy:sem-fk` (spec banco-migracoes).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { aplicar_migracoes } from '../../../backend/nucleo/banco'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
let dir: string
let dir_mig: string
let banco: DatabaseSync

const BASE =
  'CREATE TABLE pai (id INTEGER PRIMARY KEY, nome TEXT);\n' +
  'CREATE TABLE filho (id INTEGER PRIMARY KEY, pai_id INTEGER NOT NULL REFERENCES pai(id) ON DELETE CASCADE);\n' +
  'INSERT INTO pai VALUES (1, \'a\'), (2, \'b\');\n' +
  'INSERT INTO filho VALUES (10, 1), (11, 2);\n'

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'sem-fk-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  writeFileSync(path.join(dir_mig, '001_base.sql'), BASE)
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

function fk(): number {
  return (banco.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys
}
function contar(tabela: string): number {
  return (banco.prepare(`SELECT COUNT(*) AS n FROM ${tabela}`).get() as { n: number }).n
}

describe('migration marcada sem-fk', () => {
  it('recriar a tabela pai sem perder filhos e religar as chaves', () => {
    writeFileSync(
      path.join(dir_mig, '002_recria.sql'),
      '-- gangoy:sem-fk\n' +
        'CREATE TABLE pai_novo (id INTEGER PRIMARY KEY, nome TEXT, extra TEXT);\n' +
        'INSERT INTO pai_novo (id, nome) SELECT id, nome FROM pai;\n' +
        'DROP TABLE pai;\n' +
        'ALTER TABLE pai_novo RENAME TO pai;\n',
    )
    expect(aplicar_migracoes(banco, dir_mig)).toBe(2)
    expect(contar('pai')).toBe(2)
    expect(contar('filho')).toBe(2)
    expect(banco.prepare('PRAGMA foreign_key_check').all()).toEqual([])
    expect(fk()).toBe(1)
  })

  it('violação desfaz a migration: lança citando o arquivo, desfaz e religa as chaves', () => {
    writeFileSync(
      path.join(dir_mig, '002_orfao.sql'),
      '-- gangoy:sem-fk\n' +
        'DELETE FROM pai WHERE id = 1;\n' +
        'CREATE TABLE marca (x INTEGER);\n',
    )
    expect(() => aplicar_migracoes(banco, dir_mig)).toThrow(/002_orfao\.sql/)
    expect(contar('pai')).toBe(2)
    expect(contar('filho')).toBe(2)
    expect(banco.prepare("SELECT name FROM sqlite_master WHERE name = 'marca'").get()).toBeUndefined()
    expect(banco.prepare("SELECT nome FROM migrations WHERE nome = '002_orfao.sql'").get()).toBeUndefined()
    expect(fk()).toBe(1)
  })

  it('sem a marca: DROP TABLE com as chaves ligadas segue apagando em cascata', () => {
    writeFileSync(path.join(dir_mig, '002_normal.sql'), 'DELETE FROM pai WHERE id = 1;')
    aplicar_migracoes(banco, dir_mig)
    expect(contar('filho')).toBe(1)
    expect(fk()).toBe(1)
  })
})
