// resumo-geral-aprovado · 1.1 · Migration 022: `projetos.plano_aprovado_em` com backfill só para projetos que já têm cenas.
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
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig022-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '022')) cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

const colunas = (tabela: string): string[] =>
  (banco.prepare(`PRAGMA table_info(${tabela})`).all() as { name: string }[]).map((c) => c.name)

describe('migration 022_plano_aprovado', () => {
  it('cria plano_aprovado_em e preenche com atualizado_em só os projetos que já têm cenas', () => {
    aplicar_migracoes(banco, dir_mig)
    banco
      .prepare('INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES (?, ?, ?, 1, 555)')
      .run('com_cenas', 'Com cenas', 'm')
    banco
      .prepare('INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES (?, ?, ?, 1, 777)')
      .run('so_plano', 'Só plano', 'm')
    banco
      .prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES ('c1', 'com_cenas', 1, 'd', 's', 1)")
      .run()
    banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('so_plano', 1, 'a', 'b')").run()

    cpSync(path.join(MIGRATIONS, '022_plano_aprovado.sql'), path.join(dir_mig, '022_plano_aprovado.sql'))
    expect(aplicar_migracoes(banco, dir_mig)).toBe(1)

    expect(colunas('projetos')).toContain('plano_aprovado_em')

    const com = banco.prepare('SELECT plano_aprovado_em FROM projetos WHERE id = ?').get('com_cenas')
    expect(com).toEqual({ plano_aprovado_em: 555 })

    const so_plano = banco.prepare('SELECT plano_aprovado_em FROM projetos WHERE id = ?').get('so_plano')
    expect(so_plano).toEqual({ plano_aprovado_em: null })
  })
})
