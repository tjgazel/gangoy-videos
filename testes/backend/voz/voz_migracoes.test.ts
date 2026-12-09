// voz-provedores · 1.7 · Migrações 031 (projetos.provedor_elenco) e 032 (consumo_voz):
// projeto existente ganha 'local'. vozes-padrao · 3.3 · O CRUD do provedor do elenco e o ledger de
// consumo saíram; a 038 apaga as tabelas de consumo (testes/migration_038.test.ts).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { aplicar_migracoes } from '../../../backend/nucleo/banco'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const MIGRATIONS = path.join(RAIZ, 'banco', 'migrations')

let dir: string
let banco: DatabaseSync

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-voz-mig-'))
})

afterEach(() => {
  banco?.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('voz-provedores 1.7 — migration 031_projeto_elenco_provedor', () => {
  it('projeto existente antes da 031 ganha provedor_elenco local; CHECK recusa outro valor', () => {
    const dir_mig = path.join(dir, 'migrations')
    mkdirSync(dir_mig)
    for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '031')) {
      cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
    }
    banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
    banco.exec('PRAGMA foreign_keys = ON;')
    aplicar_migracoes(banco, dir_mig)
    banco
      .prepare('INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES (?, ?, ?, 1, 1)')
      .run('p-antigo', 'Série antiga', 'm')

    for (const nome of ['031_projeto_elenco_provedor.sql', '032_consumo_voz.sql']) {
      cpSync(path.join(MIGRATIONS, nome), path.join(dir_mig, nome))
    }
    expect(aplicar_migracoes(banco, dir_mig)).toBe(2)

    const coluna = (banco.prepare('PRAGMA table_info(projetos)').all() as {
      name: string
      notnull: number
      dflt_value: string | null
    }[]).find((c) => c.name === 'provedor_elenco')
    expect(coluna).toBeDefined()
    expect(coluna?.notnull).toBe(1)
    expect(coluna?.dflt_value).toBe("'local'")
    expect(banco.prepare('SELECT provedor_elenco FROM projetos WHERE id = ?').get('p-antigo')).toEqual({
      provedor_elenco: 'local',
    })
    expect(() => banco.exec("UPDATE projetos SET provedor_elenco = 'xyz' WHERE id = 'p-antigo'")).toThrow()
  })
})
