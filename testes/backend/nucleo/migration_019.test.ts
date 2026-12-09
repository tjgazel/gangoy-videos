// fila-e-historico-jobs · 1.4 · Migration 019: `jobs.finalizado_em` (D7).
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
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig019-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '019')) cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('migration 019_jobs_finalizado_em', () => {
  it('preenche finalizado_em dos jobs já finalizados e deixa NULL nos demais', () => {
    aplicar_migracoes(banco, dir_mig)
    const inserir = banco.prepare(
      "INSERT INTO jobs (id, nome, gpu, prioridade, status, criado_em, cancelado_em) VALUES (?, 'n', NULL, 'batch', ?, ?, ?)",
    )
    inserir.run('c', 'concluido', 100, null)
    inserir.run('i', 'interrompido', 200, 250)
    inserir.run('p', 'pendente', 300, null)
    cpSync(path.join(MIGRATIONS, '019_jobs_finalizado_em.sql'), path.join(dir_mig, '019_jobs_finalizado_em.sql'))
    expect(aplicar_migracoes(banco, dir_mig)).toBe(1)

    const ler = (id: string): number | null =>
      (banco.prepare('SELECT finalizado_em FROM jobs WHERE id = ?').get(id) as { finalizado_em: number | null }).finalizado_em
    expect(ler('c')).toBe(100)
    expect(ler('i')).toBe(250)
    expect(ler('p')).toBeNull()
  })
})
