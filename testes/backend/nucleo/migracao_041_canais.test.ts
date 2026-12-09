// estudio-base · 1.1 · Migration 041 (design D5): canais, canal_referencias, projetos.canal_id e
// limpeza dos projetos antigos (com filhos e jobs), preservando referências, jobs delas e vozes.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const ORIGEM = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
let dir: string
let dir_mig: string
let caminho: string
let banco: DatabaseSync | null = null

function copiar(filtro: (n: string) => boolean): void {
  for (const n of readdirSync(ORIGEM).filter((x) => x.endsWith('.sql')).filter(filtro)) {
    copyFileSync(path.join(ORIGEM, n), path.join(dir_mig, n))
  }
}

// Abre como o app abre (FK desligada durante as migrations), para provar a limpeza explícita.
function abrir(): DatabaseSync {
  if (banco?.isOpen) banco.close()
  banco = null
  banco = abrir_banco(caminho, { dir_migrations: dir_mig, log: () => {} })
  return banco
}

// Insere preenchendo as colunas obrigatórias sem padrão; `fixos` sobrescreve valores.
function inserir(b: DatabaseSync, tabela: string, fixos: Record<string, unknown>): void {
  const cols = b.prepare(`PRAGMA table_info(${tabela})`).all() as Array<{ name: string; notnull: number; dflt_value: unknown; type: string; pk: number }>
  const usar = cols.filter((c) => !(c.name in fixos) && (c.pk || (c.notnull && c.dflt_value === null)))
  const nomes = [...usar.map((c) => c.name), ...Object.keys(fixos)]
  const valores = [...usar.map((c) => (/INT|REAL/i.test(c.type) ? 1 : `${c.name}-x`)), ...Object.values(fixos)]
  b.prepare(`INSERT INTO ${tabela} (${nomes.join(', ')}) VALUES (${nomes.map(() => '?').join(', ')})`).run(...(valores as never[]))
}

const contar = (b: DatabaseSync, tabela: string): number =>
  Number((b.prepare(`SELECT COUNT(*) AS n FROM ${tabela}`).get() as { n: number | bigint }).n)

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'mig041-'))
  dir_mig = path.join(dir, 'migrations')
  mkdirSync(dir_mig)
  caminho = path.join(dir, 'b.sqlite')
})
afterEach(() => {
  if (banco?.isOpen) banco.close()
  banco = null
  rmSync(dir, { recursive: true, force: true })
})

describe('migration 041 · canais', () => {
  it('apaga projetos com filhos e jobs, preserva referências e vozes e cria as tabelas novas', () => {
    copiar((n) => n < '041')
    let b = abrir()
    for (const p of ['p1', 'p2']) {
      inserir(b, 'projetos', { id: p })
      inserir(b, 'episodios', { projeto_id: p, numero: 1 })
      inserir(b, 'cenas', { id: `c-${p}`, projeto_id: p, ordem: 1, episodio: 1 })
      inserir(b, 'personagens', { id: `pe-${p}`, projeto_id: p, nome: 'Ana' })
      inserir(b, 'documento_paginas', { projeto_id: p, numero: 1 })
      inserir(b, 'fatos_documento', { id: `f-${p}`, projeto_id: p, importancia: 'essencial' })
    }
    inserir(b, 'jobs', { id: 'j-proj', prioridade: 'batch', status: 'concluido', referencia: 'voz:p1:cena_1' })
    inserir(b, 'referencias', { id: 'r1', tipo: 'canal', url: 'https://x/c', estado: 'pronta' })
    inserir(b, 'jobs', { id: 'j-ref', prioridade: 'batch', status: 'concluido', referencia: 'canal:r1' })
    inserir(b, 'vozes_locais', { id: 'v1', nome: 'Voz', tipo: 'desenhada', descricao: 'grave', semente: 7 })

    copiar((n) => n >= '041')
    b = abrir()

    for (const t of ['projetos', 'episodios', 'cenas', 'personagens', 'documento_paginas', 'fatos_documento']) {
      expect(contar(b, t), t).toBe(0)
    }
    const jobs = (b.prepare('SELECT id FROM jobs ORDER BY id').all() as Array<{ id: string }>).map((j) => j.id)
    expect(jobs).toEqual(['j-ref'])
    expect(contar(b, 'referencias')).toBe(1)
    expect(contar(b, 'vozes_locais')).toBe(1)

    const colunas = (t: string) => (b.prepare(`PRAGMA table_info(${t})`).all() as Array<{ name: string }>).map((c) => c.name)
    expect(colunas('canais')).toEqual(
      expect.arrayContaining(['id', 'nome', 'nome_chave', 'publico', 'feito_para_criancas', 'idioma', 'marca', 'criado_em', 'atualizado_em']),
    )
    expect(colunas('canal_referencias')).toEqual(['canal_id', 'referencia_id'])
    expect(colunas('projetos')).toContain('canal_id')
  })

  it('canais recusa nome_chave repetido e valores fora da lista; vínculo cai junto com o canal', () => {
    copiar(() => true)
    const b = abrir()
    const canal = (id: string, chave: string, extra = '') =>
      b.exec(`INSERT INTO canais (id, nome, nome_chave, marca, criado_em, atualizado_em${extra ? ', ' + extra.split('=')[0] : ''})
              VALUES ('${id}', 'N', '${chave}', '{}', 't', 't'${extra ? ', ' + extra.split('=')[1] : ''})`)
    canal('k1', 'chave')
    expect(() => canal('k2', 'chave')).toThrow()
    expect(() => canal('k3', 'outra', "idioma='es'")).toThrow()
    expect(() => canal('k4', 'mais', 'feito_para_criancas=2')).toThrow()
    inserir(b, 'referencias', { id: 'r1', tipo: 'canal', url: 'https://x/c', estado: 'pronta' })
    b.exec("INSERT INTO canal_referencias (canal_id, referencia_id) VALUES ('k1', 'r1')")
    b.exec("DELETE FROM canais WHERE id = 'k1'")
    expect(contar(b, 'canal_referencias')).toBe(0)
    expect(contar(b, 'referencias')).toBe(1)
  })
})
