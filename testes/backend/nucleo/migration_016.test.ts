// episodios-e-documento · 1.3 · Migration 016: `episodios` e `cenas.episodio` (D1).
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
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig016-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '016')) cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('migration 016_episodios', () => {
  it('cenas_antigas_ficam_no_episodio_1 e apagar o projeto apaga os episódios', () => {
    aplicar_migracoes(banco, dir_mig)
    banco.prepare("INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES ('p', 't', 'm', 1, 1)").run()
    banco.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES ('c1', 'p', 1, 'd', 's', 1)").run()
    cpSync(path.join(MIGRATIONS, '016_episodios.sql'), path.join(dir_mig, '016_episodios.sql'))
    expect(aplicar_migracoes(banco, dir_mig)).toBe(1)

    expect((banco.prepare("SELECT episodio FROM cenas WHERE id = 'c1'").get() as { episodio: number }).episodio).toBe(1)
    expect(() => banco.prepare("UPDATE cenas SET episodio = 0 WHERE id = 'c1'").run()).toThrow()

    banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p', 1, 'a', 'b'), ('p', 2, 'c', 'd')").run()
    expect(() => banco.prepare("INSERT INTO episodios (projeto_id, numero) VALUES ('p', 2)").run()).toThrow()
    expect(() => banco.prepare("INSERT INTO episodios (projeto_id, numero) VALUES ('p', 0)").run()).toThrow()
    const ep = banco.prepare('SELECT titulo, resumo, texto_fonte FROM episodios WHERE numero = 1').get() as Record<string, unknown>
    expect(ep).toMatchObject({ titulo: 'a', resumo: 'b', texto_fonte: null })

    banco.prepare("DELETE FROM projetos WHERE id = 'p'").run()
    expect((banco.prepare('SELECT COUNT(*) AS n FROM episodios').get() as { n: number }).n).toBe(0)
  })
})
