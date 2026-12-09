// endurecer-app · 2.1 · Cada migration roda numa transação com o seu registro.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
let dir: string
let dir_mig: string

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'banco-mig-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

function existe_tabela(banco: ReturnType<typeof abrir_banco>, nome: string): boolean {
  return !!banco.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(nome)
}

describe('migration em transação', () => {
  it('falha_no_meio: desfaz a tabela, não registra e o erro cita o arquivo', () => {
    writeFileSync(path.join(dir_mig, '001_ok.sql'), 'CREATE TABLE a (x INTEGER);')
    writeFileSync(path.join(dir_mig, '002_ruim.sql'), 'CREATE TABLE b (x INTEGER);\nCOMANDO INVALIDO;')
    const caminho = path.join(dir, 'b.sqlite')
    expect(() => abrir_banco(caminho, { dir_migrations: dir_mig })).toThrow(/002_ruim\.sql/)

    // Reabre só com a 001 para inspecionar o estado deixado pela falha.
    rmSync(path.join(dir_mig, '002_ruim.sql'))
    const banco = abrir_banco(caminho, { dir_migrations: dir_mig })
    expect(existe_tabela(banco, 'b')).toBe(false)
    const nomes = banco.prepare('SELECT nome FROM migrations').all() as { nome: string }[]
    expect(nomes.map((n) => n.nome)).toEqual(['001_ok.sql'])
    banco.close()
  })

  it('reabrir_depois_de_corrigir: aplica a corrigida uma vez e não repete as anteriores', () => {
    writeFileSync(path.join(dir_mig, '001_ok.sql'), 'CREATE TABLE a (x INTEGER);')
    writeFileSync(path.join(dir_mig, '002_ruim.sql'), 'CREATE TABLE b (x INTEGER);\nCOMANDO INVALIDO;')
    const caminho = path.join(dir, 'b.sqlite')
    expect(() => abrir_banco(caminho, { dir_migrations: dir_mig })).toThrow()

    // A 001 não tem IF NOT EXISTS: se rodasse de novo, o CREATE TABLE falharia.
    writeFileSync(path.join(dir_mig, '002_ruim.sql'), 'CREATE TABLE b (x INTEGER);')
    const banco = abrir_banco(caminho, { dir_migrations: dir_mig })
    expect(existe_tabela(banco, 'b')).toBe(true)
    const nomes = banco.prepare('SELECT nome FROM migrations ORDER BY nome').all() as { nome: string }[]
    expect(nomes.map((n) => n.nome)).toEqual(['001_ok.sql', '002_ruim.sql'])
    banco.close()
  })
})
