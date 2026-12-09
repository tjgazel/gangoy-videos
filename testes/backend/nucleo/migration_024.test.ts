// episodio-editavel · Migration 024: `cenas.voz_audio` (voz com que o áudio da cena foi gerado).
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
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig024-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '024')) cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('migration 024_cena_voz_audio', () => {
  it('cria cenas.voz_audio, nula numa cena antiga', () => {
    aplicar_migracoes(banco, dir_mig)
    banco
      .prepare('INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES (?, ?, ?, 1, 1)')
      .run('p1', 'p1', 'm')
    banco
      .prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES ('c1', 'p1', 1, 'd', 's', 1)")
      .run()

    cpSync(path.join(MIGRATIONS, '024_cena_voz_audio.sql'), path.join(dir_mig, '024_cena_voz_audio.sql'))
    expect(aplicar_migracoes(banco, dir_mig)).toBe(1)

    const cols = (banco.prepare('PRAGMA table_info(cenas)').all() as { name: string }[]).map((c) => c.name)
    expect(cols).toContain('voz_audio')
    expect(banco.prepare('SELECT voz_audio FROM cenas WHERE id = ?').get('c1')).toEqual({ voz_audio: null })
  })
})
