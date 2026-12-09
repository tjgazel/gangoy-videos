// Tarefa 1.3 · pares português/inglês dos prompts visuais (migration 026, hash e par desatualizado).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { aplicar_migracoes } from '../../../backend/nucleo/banco'
import { hash_par, par_desatualizado } from '../../../backend/traducao/pares_traducao'
import { listar_cenas } from '../../../backend/roteiro/enredo'
import { listar_personagens } from '../../../backend/personagens/personagens'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
let dir: string
let dir_mig: string
let banco: DatabaseSync

function inserir_base(): void {
  banco.prepare('INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES (?, ?, ?, 1, 1)').run('p1', 'p1', 'm')
  banco
    .prepare("INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, origem, criado_em) VALUES ('pe1', 'p1', 'Ana', 'moça alta', 's', 'usuario', 1)")
    .run()
  banco
    .prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES ('c1', 'p1', 1, 'd', 's', 1)")
    .run()
}

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'par-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '026')) cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('hash_par e par_desatualizado', () => {
  it('hash_par é sha256 de pt, NUL e en, com trim', () => {
    expect(hash_par(' a ', 'b ')).toBe(createHash('sha256').update('a\u0000b').digest('hex'))
    expect(hash_par(null, null)).toBe(createHash('sha256').update('\u0000').digest('hex'))
  })
  it('vazios: em dia; um lado só: desatualizado', () => {
    expect(par_desatualizado(null, '  ', null)).toBe(false)
    expect(par_desatualizado('x', null, null)).toBe(true)
    expect(par_desatualizado(null, 'y', hash_par(null, 'y'))).toBe(true)
  })
  it('dois lados: depende do sinc', () => {
    expect(par_desatualizado('a', 'b', null)).toBe(true)
    expect(par_desatualizado('a', 'b', hash_par('a', 'b'))).toBe(false)
    expect(par_desatualizado('a2', 'b', hash_par('a', 'b'))).toBe(true)
  })
})

describe('migration 026_prompts_bilingues', () => {
  it('cria as colunas novas, nulas em linhas antigas', () => {
    aplicar_migracoes(banco, dir_mig)
    inserir_base()
    cpSync(path.join(MIGRATIONS, '026_prompts_bilingues.sql'), path.join(dir_mig, '026_prompts_bilingues.sql'))
    expect(aplicar_migracoes(banco, dir_mig)).toBe(1)
    expect(banco.prepare('SELECT prompt_visual_pt, prompt_movimento, prompt_movimento_pt, sinc_visual, sinc_movimento FROM cenas').get()).toEqual({
      prompt_visual_pt: null, prompt_movimento: null, prompt_movimento_pt: null, sinc_visual: null, sinc_movimento: null,
    })
    expect(banco.prepare('SELECT descricao_visual_en, sinc_visual FROM personagens').get()).toEqual({ descricao_visual_en: null, sinc_visual: null })
  })
})

describe('leitura dos pares', () => {
  beforeEach(() => {
    cpSync(path.join(MIGRATIONS, '026_prompts_bilingues.sql'), path.join(dir_mig, '026_prompts_bilingues.sql'))
    aplicar_migracoes(banco, dir_mig)
    inserir_base()
  })

  it('editar um lado desatualiza o par do personagem', () => {
    banco
      .prepare('UPDATE personagens SET descricao_visual_en = ?, sinc_visual = ? WHERE id = ?')
      .run('tall woman', hash_par('moça alta', 'tall woman'), 'pe1')
    const antes = listar_personagens(banco, 'p1')[0]
    expect(antes.traducao_desatualizada).toBe(false)
    expect(antes.descricao_visual_en).toBe('tall woman')
    banco.prepare('UPDATE personagens SET descricao_visual = ? WHERE id = ?').run('moça baixa', 'pe1')
    expect(listar_personagens(banco, 'p1')[0].traducao_desatualizada).toBe(true)
  })

  it('par gerado em dia na cena', () => {
    banco
      .prepare('UPDATE cenas SET prompt_visual = ?, prompt_visual_pt = ?, sinc_visual = ? WHERE id = ?')
      .run('a forest', 'uma floresta', hash_par('uma floresta', 'a forest'), 'c1')
    const c = listar_cenas(banco, 'p1')[0]
    expect(c.prompt_visual_pt).toBe('uma floresta')
    expect(c.traducao_desatualizada).toEqual({ visual: false, movimento: false })
  })
})
