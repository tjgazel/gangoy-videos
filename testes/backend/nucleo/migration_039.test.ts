// estudar-referencias · 1.3 · Migration 039 (design D8): cria `referencias` e `referencias_videos`
// com os CHECKs, a url única só quando não nula e o cascade dos vídeos.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { aplicar_migracoes } from '../../../backend/nucleo/banco'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
const NOME = '039_referencias.sql'
let dir: string
let dir_mig: string
let banco: DatabaseSync

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig039-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '039')) cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

const inserir_ref = (id: string, url: string | null, tipo = 'canal', estado = 'listando'): void => {
  banco
    .prepare('INSERT INTO referencias (id, tipo, url, nome, estado, criada_em, atualizada_em) VALUES (?, ?, ?, ?, ?, 1, 1)')
    .run(id, tipo, url, 'nome', estado)
}
const inserir_video = (id: string, ref: string, video: string, estado = 'pendente'): void => {
  banco
    .prepare(`INSERT INTO referencias_videos (id, referencia_id, video_id, titulo, duracao_s, selecionado, estado, atualizada_em)
      VALUES (?, ?, ?, 't', 60, 1, ?, 1)`)
    .run(id, ref, video, estado)
}

describe('migration 039_referencias', () => {
  it('cria as tabelas com CHECKs, url única e cascade', () => {
    aplicar_migracoes(banco, dir_mig)
    cpSync(path.join(MIGRATIONS, NOME), path.join(dir_mig, NOME))
    expect(aplicar_migracoes(banco, dir_mig)).toBe(1)

    inserir_ref('r1', 'https://www.youtube.com/@X')
    expect(() => inserir_ref('r2', 'https://www.youtube.com/@X')).toThrow()
    inserir_ref('a1', null, 'arquivo')
    inserir_ref('a2', null, 'arquivo')
    expect(() => inserir_ref('r3', 'u3', 'playlist')).toThrow()
    expect(() => inserir_ref('r4', 'u4', 'canal', 'feito')).toThrow()

    inserir_video('v1', 'r1', 'abc')
    expect(() => inserir_video('v2', 'r1', 'abc')).toThrow()
    expect(() => inserir_video('v3', 'r1', 'def', 'pronto')).toThrow()
    expect(() => inserir_video('v4', 'nao-existe', 'ghi')).toThrow()

    banco.prepare('DELETE FROM referencias WHERE id = ?').run('r1')
    expect(banco.prepare('SELECT COUNT(*) AS n FROM referencias_videos').get()).toEqual({ n: 0 })
  })
})
