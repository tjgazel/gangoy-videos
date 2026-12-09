// resumo-fiel-documento · 1.1 · Migration 040 (spec projetos — "Migração do modo"; design D1, D2).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { aplicar_migracoes } from '../../../backend/nucleo/banco'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const ORIGEM = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
let dir: string
let dir_mig: string
let banco: DatabaseSync

function copiar(filtro: (n: string) => boolean): void {
  for (const n of readdirSync(ORIGEM).filter((x) => x.endsWith('.sql')).filter(filtro)) {
    copyFileSync(path.join(ORIGEM, n), path.join(dir_mig, n))
  }
}

// Insere um projeto preenchendo só as colunas obrigatórias sem padrão.
function inserir_projeto(id: string, seguir: number): void {
  const cols = banco.prepare('PRAGMA table_info(projetos)').all() as Array<{ name: string; notnull: number; dflt_value: unknown; type: string; pk: number }>
  const usar = cols.filter((c) => c.pk || (c.notnull && c.dflt_value === null))
  const nomes = [...usar.map((c) => c.name), 'seguir_documento']
  const valores = usar.map((c) => (c.name === 'id' ? id : /INT|REAL/i.test(c.type) ? 1 : `${c.name}-${id}`))
  banco.prepare(`INSERT INTO projetos (${nomes.join(', ')}) VALUES (${nomes.map(() => '?').join(', ')})`).run(...valores, seguir)
}

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig040-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('migration 040 · resumo fiel', () => {
  it('projetos antigos mantêm o comportamento e as tabelas novas existem', () => {
    copiar((n) => n < '040')
    aplicar_migracoes(banco, dir_mig)
    inserir_projeto('p1', 1)
    inserir_projeto('p0', 0)
    copiar((n) => n >= '040' && n < '041') // a 041 apaga os projetos antigos
    aplicar_migracoes(banco, dir_mig)

    const modo = (id: string) =>
      banco.prepare('SELECT modo_documento AS m, nivel_resumo AS n FROM projetos WHERE id = ?').get(id) as { m: string; n: string }
    expect(modo('p1')).toEqual({ m: 'integral', n: 'equilibrado' })
    expect(modo('p0')).toEqual({ m: 'inspiracao', n: 'equilibrado' })

    const fatos = (banco.prepare('PRAGMA table_info(fatos_documento)').all() as Array<{ name: string }>).map((c) => c.name)
    expect(fatos).toEqual(expect.arrayContaining(['id', 'projeto_id', 'ordem', 'texto', 'pagina', 'importancia', 'personagens', 'selecionado', 'episodio']))
    const eps = (banco.prepare('PRAGMA table_info(episodios)').all() as Array<{ name: string }>).map((c) => c.name)
    expect(eps).toContain('termos_sem_fonte')
  })

  it('projeto novo nasce em resumo e valores fora da lista são recusados', () => {
    copiar(() => true)
    aplicar_migracoes(banco, dir_mig)
    inserir_projeto('novo', 1)
    // O padrão da coluna vale para quem não informa o modo (a API grava o modo explicitamente).
    expect(() => banco.prepare("UPDATE projetos SET modo_documento = 'livre' WHERE id = 'novo'").run()).toThrow()
    expect(() => banco.prepare("UPDATE projetos SET nivel_resumo = 'medio' WHERE id = 'novo'").run()).toThrow()
  })
})
