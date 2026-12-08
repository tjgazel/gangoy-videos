// voz-provedores · 1.7 · Migrações 031 (projetos.provedor_elenco) e 032 (consumo_voz):
// projeto existente ganha 'local'; o ledger de consumo aceita uma linha por síntese e agrega;
// o CRUD do projeto grava, lê e preserva o provedor do elenco.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { abrir_banco, aplicar_migracoes } from '../backend/banco'
import { atualizar_projeto, criar_projeto, obter_projeto } from '../backend/modulos/projetos'
import { esquema_projeto_resposta } from '../compartilhado/contratos/projeto'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATIONS = path.join(RAIZ, 'banco', 'migrations')

let dir: string
let banco: DatabaseSync

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-voz-mig-'))
})

afterEach(() => {
  banco?.close()
  rmSync(dir, { recursive: true, force: true })
})

function dados_base() {
  return {
    titulo: 'Projeto com elenco',
    descricao: 'Descrição de teste',
    modelo: 'llama3:8b',
    estilo: null as string | null,
    resolucao: '720p' as const,
    duracao_cena_s: 5,
    num_cenas: 5,
    modo_voz: 'narrado' as 'narrado' | 'personagens',
    voz_narrador: 'pf_dora',
  }
}

describe('voz-provedores 1.7 — migration 031_projeto_elenco_provedor', () => {
  it('projeto existente antes da 031 ganha provedor_elenco local; CHECK recusa outro valor', () => {
    const dir_mig = path.join(dir, 'migrations')
    mkdirSync(dir_mig)
    for (const arq of readdirSync(MIGRATIONS).filter((f) => f < '031')) {
      cpSync(path.join(MIGRATIONS, arq), path.join(dir_mig, arq))
    }
    banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
    banco.exec('PRAGMA foreign_keys = ON;')
    aplicar_migracoes(banco, dir_mig)
    banco
      .prepare('INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES (?, ?, ?, 1, 1)')
      .run('p-antigo', 'Série antiga', 'm')

    for (const nome of ['031_projeto_elenco_provedor.sql', '032_consumo_voz.sql']) {
      cpSync(path.join(MIGRATIONS, nome), path.join(dir_mig, nome))
    }
    expect(aplicar_migracoes(banco, dir_mig)).toBe(2)

    const coluna = (banco.prepare('PRAGMA table_info(projetos)').all() as {
      name: string
      notnull: number
      dflt_value: string | null
    }[]).find((c) => c.name === 'provedor_elenco')
    expect(coluna).toBeDefined()
    expect(coluna?.notnull).toBe(1)
    expect(coluna?.dflt_value).toBe("'local'")
    expect(banco.prepare('SELECT provedor_elenco FROM projetos WHERE id = ?').get('p-antigo')).toEqual({
      provedor_elenco: 'local',
    })
    expect(() => banco.exec("UPDATE projetos SET provedor_elenco = 'xyz' WHERE id = 'p-antigo'")).toThrow()
  })
})

describe('voz-provedores 1.7 — migration 032_consumo_voz', () => {
  it('aceita duas sínteses e agrega caracteres e créditos', () => {
    banco = abrir_banco(path.join(dir, 'app.sqlite'))
    banco
      .prepare('INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES (?, ?, ?, 1, 1)')
      .run('p1', 'Projeto', 'm')
    const inserir = banco.prepare(`
      INSERT INTO consumo_voz (projeto_id, ordem, provedor, modelo, caracteres, creditos, criado_em)
      VALUES (?, ?, 'eleven', 'eleven_multilingual_v2', ?, ?, ?)
    `)
    // Sem UNIQUE: regerar a mesma cena cria outra linha.
    inserir.run('p1', 1, 1000, 1000, 10)
    inserir.run('p1', 1, 500, 500, 20)

    const total = banco
      .prepare('SELECT COUNT(*) AS linhas, SUM(caracteres) AS caracteres, SUM(creditos) AS creditos FROM consumo_voz WHERE projeto_id = ?')
      .get('p1')
    expect(total).toEqual({ linhas: 2, caracteres: 1500, creditos: 1500 })

    const indices = banco.prepare('PRAGMA index_list(consumo_voz)').all() as { name: string }[]
    expect(indices.length).toBeGreaterThan(0)
  })
})

describe('voz-provedores 1.7 — CRUD do provedor do elenco', () => {
  it('cria com local por padrão, atualiza para nuvem e preserva quando o campo não vem', () => {
    banco = abrir_banco(path.join(dir, 'app.sqlite'))
    const projeto = criar_projeto(banco, dados_base())
    expect(projeto.provedor_elenco).toBe('local')
    expect(obter_projeto(banco, projeto.id)?.provedor_elenco).toBe('local')
    // A resposta real valida no contrato compartilhado (`.strict()`).
    expect(() => esquema_projeto_resposta.parse(projeto)).not.toThrow()

    const nuvem = atualizar_projeto(banco, projeto.id, { ...dados_base(), provedor_elenco: 'nuvem' })
    expect(nuvem?.provedor_elenco).toBe('nuvem')
    expect(obter_projeto(banco, projeto.id)?.provedor_elenco).toBe('nuvem')

    const sem_campo = atualizar_projeto(banco, projeto.id, { ...dados_base(), titulo: 'Outro título' })
    expect(sem_campo?.titulo).toBe('Outro título')
    expect(sem_campo?.provedor_elenco).toBe('nuvem')
  })

  it('cria diretamente com nuvem quando o campo vem', () => {
    banco = abrir_banco(path.join(dir, 'app.sqlite'))
    const projeto = criar_projeto(banco, { ...dados_base(), provedor_elenco: 'nuvem' })
    expect(projeto.provedor_elenco).toBe('nuvem')
    expect(obter_projeto(banco, projeto.id)?.provedor_elenco).toBe('nuvem')
  })
})
