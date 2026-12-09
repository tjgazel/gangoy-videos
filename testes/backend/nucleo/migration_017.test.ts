// episodios-e-documento · 4.8 · Migration 017: `episodios.blocos` e ajuste de `max_min_episodio` (D9).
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
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig017-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '017')) cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('migration 017_episodio_blocos', () => {
  it('cria episodios.blocos, leva fora da faixa 3..10 para 5 e mantém valores válidos', () => {
    aplicar_migracoes(banco, dir_mig)
    const ins = banco.prepare("INSERT INTO projetos (id, titulo, modelo, max_min_episodio, criado_em, atualizado_em) VALUES (?, 't', 'm', ?, 1, 1)")
    ins.run('a', 1)
    ins.run('b', 4)
    ins.run('c', 30)
    banco.prepare("INSERT INTO episodios (projeto_id, numero) VALUES ('b', 1)").run()
    cpSync(path.join(MIGRATIONS, '017_episodio_blocos.sql'), path.join(dir_mig, '017_episodio_blocos.sql'))
    expect(aplicar_migracoes(banco, dir_mig)).toBe(1)

    const cols = (banco.prepare('PRAGMA table_info(episodios)').all() as { name: string }[]).map((c) => c.name)
    expect(cols).toContain('blocos')
    expect((banco.prepare("SELECT blocos FROM episodios WHERE projeto_id = 'b'").get() as { blocos: unknown }).blocos).toBeNull()
    const v = (id: string) => (banco.prepare('SELECT max_min_episodio AS m FROM projetos WHERE id = ?').get(id) as { m: number }).m
    expect(v('a')).toBe(5)
    expect(v('b')).toBe(4)
    expect(v('c')).toBe(5)
  })
})
