// episodio-editavel · 1.1 · Migration 023: assinaturas por cena (`cenas.assinatura_*`) e tabela `sugestoes_cena`.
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
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig023-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '023')) cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

const colunas = (tabela: string): string[] =>
  (banco.prepare(`PRAGMA table_info(${tabela})`).all() as { name: string }[]).map((c) => c.name)

const inserir_projeto = (id: string): void => {
  banco
    .prepare('INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES (?, ?, ?, 1, 1)')
    .run(id, id, 'm')
}

describe('migration 023_cena_edicao', () => {
  it('cria as três assinaturas em cenas, nulas numa cena antiga', () => {
    aplicar_migracoes(banco, dir_mig)
    inserir_projeto('p1')
    banco
      .prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES ('c1', 'p1', 1, 'd', 's', 1)")
      .run()

    cpSync(path.join(MIGRATIONS, '023_cena_edicao.sql'), path.join(dir_mig, '023_cena_edicao.sql'))
    expect(aplicar_migracoes(banco, dir_mig)).toBe(1)

    const cols = colunas('cenas')
    expect(cols).toContain('assinatura_voz')
    expect(cols).toContain('assinatura_imagem')
    expect(cols).toContain('assinatura_video')

    const cena = banco
      .prepare('SELECT assinatura_voz, assinatura_imagem, assinatura_video FROM cenas WHERE id = ?')
      .get('c1')
    expect(cena).toEqual({ assinatura_voz: null, assinatura_imagem: null, assinatura_video: null })
  })

  it('sugestoes_cena aceita uma linha, recusa alvo inválido e chave duplicada', () => {
    aplicar_migracoes(banco, dir_mig)
    cpSync(path.join(MIGRATIONS, '023_cena_edicao.sql'), path.join(dir_mig, '023_cena_edicao.sql'))
    aplicar_migracoes(banco, dir_mig)
    inserir_projeto('p1')

    const inserir = (alvo: string): void => {
      banco
        .prepare('INSERT INTO sugestoes_cena (projeto_id, ordem, alvo, conteudo, criado_em) VALUES (?, ?, ?, ?, ?)')
        .run('p1', 1, alvo, '{"texto":"oi"}', 10)
    }

    inserir('fala')
    expect(banco.prepare('SELECT COUNT(*) AS n FROM sugestoes_cena').get()).toEqual({ n: 1 })
    expect(() => inserir('x')).toThrow(/CHECK/)
    expect(() => inserir('fala')).toThrow(/UNIQUE|PRIMARY KEY/)
    inserir('imagem')
    expect(banco.prepare('SELECT COUNT(*) AS n FROM sugestoes_cena').get()).toEqual({ n: 2 })
  })

  it('apagar o projeto apaga a sugestão (cascata)', () => {
    aplicar_migracoes(banco, dir_mig)
    cpSync(path.join(MIGRATIONS, '023_cena_edicao.sql'), path.join(dir_mig, '023_cena_edicao.sql'))
    aplicar_migracoes(banco, dir_mig)
    inserir_projeto('p1')
    banco
      .prepare('INSERT INTO sugestoes_cena (projeto_id, ordem, alvo, conteudo, criado_em) VALUES (?, ?, ?, ?, ?)')
      .run('p1', 1, 'fala', '{}', 10)

    banco.prepare('DELETE FROM projetos WHERE id = ?').run('p1')
    expect(banco.prepare('SELECT COUNT(*) AS n FROM sugestoes_cena').get()).toEqual({ n: 0 })
  })
})
