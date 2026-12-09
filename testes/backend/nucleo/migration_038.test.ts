// vozes-padrao · 3.3 · Migration 038 (spec configuracao-provedores — "Chave antiga do ElevenLabs
// apagada"; design D7): as tabelas de consumo de voz somem, as linhas `elevenlabs` de `provedores`
// saem e as do YouTube seguem iguais.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { aplicar_migracoes } from '../../../backend/nucleo/banco'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
const NOME = '038_remover_consumo_eleven.sql'
let dir: string
let dir_mig: string
let banco: DatabaseSync

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig038-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '038')) cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

const tabelas = (): string[] =>
  (banco.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name)

describe('migration 038_remover_consumo_eleven', () => {
  it('apaga o consumo de voz e as linhas do ElevenLabs, e mantém o YouTube', () => {
    aplicar_migracoes(banco, dir_mig)
    banco.prepare('INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES (?, ?, ?, 1, 1)').run('p1', 'p1', 'm')
    banco.exec(`INSERT INTO consumo_voz (projeto_id, ordem, provedor, modelo, caracteres, creditos, criado_em)
      VALUES ('p1', 1, 'eleven', 'eleven_multilingual_v2', 10, 10, 1)`)
    const inserir = banco.prepare('INSERT INTO provedores (provedor, campo, valor, secreto, atualizado_em) VALUES (?, ?, ?, ?, 1)')
    inserir.run('elevenlabs', 'api_key', 'cifrado-base64', 1)
    inserir.run('elevenlabs', 'cota_creditos_mensal', '10000', 0)
    inserir.run('youtube', 'client_id', 'id-123', 0)
    inserir.run('youtube', 'client_secret', 'segredo-cifrado', 1)
    expect(tabelas()).toEqual(expect.arrayContaining(['consumo_voz', 'consumo_voz_previa']))

    cpSync(path.join(MIGRATIONS, NOME), path.join(dir_mig, NOME))
    expect(aplicar_migracoes(banco, dir_mig)).toBe(1)

    expect(tabelas()).not.toContain('consumo_voz')
    expect(tabelas()).not.toContain('consumo_voz_previa')
    expect(banco.prepare("SELECT COUNT(*) AS n FROM provedores WHERE provedor = 'elevenlabs'").get()).toEqual({ n: 0 })
    expect(banco.prepare("SELECT campo, valor, secreto FROM provedores WHERE provedor = 'youtube' ORDER BY campo").all()).toEqual([
      { campo: 'client_id', valor: 'id-123', secreto: 0 },
      { campo: 'client_secret', valor: 'segredo-cifrado', secreto: 1 },
    ])
    // O projeto continua intacto (a tabela `projetos` não é reconstruída).
    expect(banco.prepare('SELECT id FROM projetos').all()).toEqual([{ id: 'p1' }])
  })
})
