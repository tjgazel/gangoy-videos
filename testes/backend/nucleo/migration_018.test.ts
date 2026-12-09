// elenco-vozes-e-imagens · 2.1 · Migration 018: `cenas.presentes` e `cenas.variacao` (D3/D4).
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
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig018-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '018')) cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('migration 018_cena_presentes_variacao', () => {
  it('cenas antigas ficam com presentes NULL e variacao 0', () => {
    aplicar_migracoes(banco, dir_mig)
    banco.prepare("INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES ('p', 't', 'm', 1, 1)").run()
    banco.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES ('c1', 'p', 1, 'd', 's', 1)").run()
    cpSync(path.join(MIGRATIONS, '018_cena_presentes_variacao.sql'), path.join(dir_mig, '018_cena_presentes_variacao.sql'))
    expect(aplicar_migracoes(banco, dir_mig)).toBe(1)

    const linha = banco.prepare("SELECT presentes, variacao FROM cenas WHERE id = 'c1'").get() as {
      presentes: unknown
      variacao: number
    }
    expect(linha.presentes).toBeNull()
    expect(linha.variacao).toBe(0)
  })
})
