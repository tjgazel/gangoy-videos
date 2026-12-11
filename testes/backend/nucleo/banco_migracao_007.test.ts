// apagar-serie · 1.1 (D7) · Migração 007: `vozes_locais.projeto_id` passa a `ON DELETE SET NULL`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { excluir_projeto } from '../../../backend/projetos/projetos'
import { projeto_de_teste } from '../../apoio/auxiliar_enredo'

const DIR_MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
let dir: string
let banco: DatabaseSync

beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'gangoy-mig007-')) })
afterEach(() => {
  try { banco.close() } catch { /* já fechado */ }
  rmSync(dir, { recursive: true, force: true })
})

function abrir(dir_mig: string, arquivo = 'b.sqlite'): DatabaseSync {
  return abrir_banco(path.join(dir, arquivo), { dir_migrations: dir_mig, log: () => {} })
}

describe('migração 007: vozes sem dono', () => {
  it('banco migrado até a 006: as três vozes seguem iguais e sem violação de chave', () => {
    const dir_antigo = path.join(dir, 'ate-006')
    mkdirSync(dir_antigo)
    for (const n of readdirSync(DIR_MIGRATIONS).filter((n) => n < '007')) copyFileSync(path.join(DIR_MIGRATIONS, n), path.join(dir_antigo, n))
    banco = abrir(dir_antigo, 'uso.sqlite')
    const projeto = projeto_de_teste(banco)
    banco.prepare(`INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, criada_em, idioma, fonte, licenca, link_fonte, genero, faixa_etaria) VALUES ('padrao-x', 'Padrão X', 'desenhada', 'd', 3, 1, 'pt', 'f', 'l', 'k', 'feminino', 'adulto')`).run()
    banco.prepare(`INSERT INTO vozes_locais (id, nome, tipo, arquivo_referencia, transcricao_referencia, autorizacao_em, criada_em) VALUES ('u1', 'Minha', 'clonada', 'u1.wav', 'oi', 5, 2)`).run()
    banco.prepare(`INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, criada_em, idioma, projeto_id, medidas) VALUES ('s1', 'Da série', 'desenhada', 'd', 9, 3, 'pt', ?, '{"f0":1}')`).run(projeto)
    const antes = banco.prepare('SELECT * FROM vozes_locais ORDER BY id').all()
    banco.close()

    banco = abrir(DIR_MIGRATIONS, 'uso.sqlite')
    expect(banco.prepare('SELECT * FROM vozes_locais ORDER BY id').all()).toEqual(antes)
    expect(banco.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  })

  it('apagar a série deixa a voz dela com projeto_id nulo e as outras iguais', () => {
    banco = abrir(DIR_MIGRATIONS)
    const projeto = projeto_de_teste(banco)
    const inserir = (id: string, dono: string | null) => banco.prepare(`INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, criada_em, projeto_id) VALUES (?, ?, 'desenhada', 'voz', 1, 1, ?)`).run(id, `Voz ${id}`, dono)
    inserir('da-serie', projeto)
    inserir('do-usuario', null)
    excluir_projeto(banco, projeto)
    expect(banco.prepare('SELECT id, projeto_id FROM vozes_locais ORDER BY id').all()).toEqual([
      { id: 'da-serie', projeto_id: null },
      { id: 'do-usuario', projeto_id: null },
    ])
  })

  it('série inexistente é recusada pelo banco', () => {
    banco = abrir(DIR_MIGRATIONS)
    expect(() => banco.prepare(`INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, criada_em, projeto_id) VALUES ('x', 'X', 'desenhada', 'd', 1, 1, 'nao-existe')`).run()).toThrow()
  })
})
