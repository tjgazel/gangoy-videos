// episodios-e-documento · 1.2 · Migration 015: recria `projetos` sem perder filhos (D4).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { aplicar_migracoes } from '../../../backend/nucleo/banco'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
const NOVAS = ['max_min_episodio', 'documento_historia', 'documento_nome']
let dir: string
let dir_mig: string
let banco: DatabaseSync

type Coluna = { name: string; type: string; notnull: number; dflt_value: string | null; pk: number }

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig015-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  // só até a 014: cada teste aplica a 015 quando quiser
  for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '015')) cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

function colunas(): Coluna[] {
  const linhas = banco.prepare('PRAGMA table_info(projetos)').all() as Array<Coluna & { cid: number }>
  return linhas.map(({ name, type, notnull, dflt_value, pk }) => ({ name, type, notnull, dflt_value, pk }))
}
function contar(tabela: string): number {
  return (banco.prepare(`SELECT COUNT(*) AS n FROM ${tabela}`).get() as { n: number }).n
}
function aplicar_015(): number {
  cpSync(path.join(MIGRATIONS, '015_projetos_episodio.sql'), path.join(dir_mig, '015_projetos_episodio.sql'))
  return aplicar_migracoes(banco, dir_mig)
}

describe('migration 015_projetos_episodio', () => {
  it('recria_projetos_sem_perder_filhos', () => {
    aplicar_migracoes(banco, dir_mig)
    const antes = colunas()
    for (const id of ['p1', 'p2']) {
      banco
        .prepare("INSERT INTO projetos (id, titulo, modelo, num_cenas, criado_em, atualizado_em, alias) VALUES (?, 't', 'm', 5, 1, 1, ?)")
        .run(id, `alias_${id}`)
      banco
        .prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES (?, ?, 1, 'd', 's', 1)")
        .run(`c_${id}`, id)
      banco
        .prepare("INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, criado_em) VALUES (?, ?, 'n', 'd', 's', 1)")
        .run(`pe_${id}`, id)
    }
    banco.prepare("UPDATE projetos SET modo_video = 'movimento', modelo_movimento = 'wan', voz_narrador = 'x' WHERE id = 'p1'").run()

    expect(aplicar_015()).toBe(1)

    expect(contar('projetos')).toBe(2)
    expect(contar('cenas')).toBe(2)
    expect(contar('personagens')).toBe(2)
    expect(banco.prepare('PRAGMA foreign_key_check').all()).toEqual([])
    expect((banco.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys).toBe(1)

    // colunas antigas intactas (nome, tipo, notnull, default, pk) mais as 3 novas no fim
    const depois = colunas()
    expect(depois.filter((c) => !NOVAS.includes(c.name))).toEqual(antes)
    expect(depois.map((c) => c.name).slice(-3)).toEqual(NOVAS)

    const p1 = banco.prepare("SELECT * FROM projetos WHERE id = 'p1'").get() as Record<string, unknown>
    expect(p1).toMatchObject({
      modo_video: 'movimento',
      modelo_movimento: 'wan',
      voz_narrador: 'x',
      alias: 'alias_p1',
      max_min_episodio: 3,
      documento_historia: null,
      documento_nome: null,
    })
  })

  it('num_cenas_sem_teto_de_30 e demais checks mantidos', () => {
    aplicar_015()
    banco.prepare("INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES ('p', 't', 'm', 1, 1)").run()
    expect(() => banco.prepare("UPDATE projetos SET num_cenas = 60 WHERE id = 'p'").run()).not.toThrow()
    expect(() => banco.prepare("UPDATE projetos SET num_cenas = 0 WHERE id = 'p'").run()).not.toThrow()
    expect(() => banco.prepare("UPDATE projetos SET num_cenas = -1 WHERE id = 'p'").run()).toThrow()
    expect(() => banco.prepare("UPDATE projetos SET max_min_episodio = 31 WHERE id = 'p'").run()).toThrow()
    expect(() => banco.prepare("UPDATE projetos SET max_min_episodio = 0 WHERE id = 'p'").run()).toThrow()
    expect(() => banco.prepare("UPDATE projetos SET modo_video = 'x' WHERE id = 'p'").run()).toThrow()
    expect(() => banco.prepare("UPDATE projetos SET resolucao = '4k' WHERE id = 'p'").run()).toThrow()
    // índice único do alias recriado
    banco.prepare("INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em, alias) VALUES ('q', 't', 'm', 1, 1, 'a')").run()
    expect(() =>
      banco.prepare("INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em, alias) VALUES ('r', 't', 'm', 1, 1, 'a')").run(),
    ).toThrow()
  })
})
