// endurecer-app · 2.2 · Chaves estrangeiras ativas e limpeza de órfãos antigos.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { canal_semente } from '../../apoio/canal_semente'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-fk-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

function inserir_projeto(banco: DatabaseSync, id: string): void {
  banco
    .prepare('INSERT INTO projetos (id, titulo, canal_id, criado_em, atualizado_em, formato) VALUES (?, ?, ?, 1, 1, ?)')
    .run(id, 't', canal_semente(banco), formato_json_padrao_teste())
}
function inserir_cena(banco: DatabaseSync, id: string, projeto_id: string, ordem = 1): void {
  banco
    .prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES (?, ?, ?, 'd', 's', 1)")
    .run(id, projeto_id, ordem)
}
function inserir_personagem(banco: DatabaseSync, id: string, projeto_id: string): void {
  banco
    .prepare(
      "INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, criado_em) VALUES (?, ?, ?, 'd', 's', 1)",
    )
    .run(id, projeto_id, id)
}
function contar(banco: DatabaseSync, tabela: string): number {
  return (banco.prepare(`SELECT COUNT(*) AS n FROM ${tabela}`).get() as { n: number }).n
}

describe('chaves estrangeiras', () => {
  it('cascade_funciona: apagar o projeto apaga personagens e cenas', () => {
    const banco = abrir_banco(path.join(dir, 'a.sqlite'))
    expect((banco.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys).toBe(1)
    inserir_projeto(banco, 'p1')
    inserir_personagem(banco, 'pe1', 'p1')
    inserir_cena(banco, 'c1', 'p1')
    banco.prepare('DELETE FROM projetos WHERE id = ?').run('p1')
    expect(contar(banco, 'personagens')).toBe(0)
    expect(contar(banco, 'cenas')).toBe(0)
    banco.close()
  })

  it('orfaos_antigos_limpos: a cena órfã é apagada, o log informa 1 linha e foreign_keys vale 1', () => {
    const caminho = path.join(dir, 'b.sqlite')
    abrir_banco(caminho).close()
    // Prepara o órfão numa conexão com foreign_keys desligado.
    const preparo = new DatabaseSync(caminho)
    preparo.exec('PRAGMA foreign_keys = OFF')
    inserir_projeto(preparo, 'p1')
    inserir_cena(preparo, 'c_ok', 'p1', 1)
    inserir_cena(preparo, 'c_orfa', 'fantasma', 1)
    expect(contar(preparo, 'cenas')).toBe(2)
    preparo.close()

    const logs: string[] = []
    const banco = abrir_banco(caminho, { log: (m) => logs.push(m) })
    expect(contar(banco, 'cenas')).toBe(1)
    expect(banco.prepare('SELECT id FROM cenas').get()).toMatchObject({ id: 'c_ok' })
    expect(logs.join('\n')).toMatch(/1 linha.*cenas|cenas.*1 linha/)
    expect((banco.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys).toBe(1)
    banco.close()
  })

  it('filho_sem_pai_recusado: inserir cena com projeto inexistente falha', () => {
    const banco = abrir_banco(path.join(dir, 'c.sqlite'))
    expect(() => inserir_cena(banco, 'c1', 'inexistente')).toThrow(/FOREIGN KEY/i)
    banco.close()
  })

  it('violacao_sem_cascade: falha com mensagem em pt-BR e não apaga dados', () => {
    const dir_mig = path.join(dir, 'mig')
    mkdirSync(dir_mig)
    writeFileSync(
      path.join(dir_mig, '001.sql'),
      'CREATE TABLE pai (id TEXT PRIMARY KEY); CREATE TABLE filho (id TEXT PRIMARY KEY, pai_id TEXT REFERENCES pai(id));',
    )
    const caminho = path.join(dir, 'd.sqlite')
    abrir_banco(caminho, { dir_migrations: dir_mig }).close()
    const preparo = new DatabaseSync(caminho)
    preparo.exec("PRAGMA foreign_keys = OFF; INSERT INTO filho (id, pai_id) VALUES ('f1', 'fantasma');")
    preparo.close()
    expect(() => abrir_banco(caminho, { dir_migrations: dir_mig })).toThrow(/filho/)
    const conferir = new DatabaseSync(caminho)
    expect(contar(conferir, 'filho')).toBe(1)
    conferir.close()
  })
})
