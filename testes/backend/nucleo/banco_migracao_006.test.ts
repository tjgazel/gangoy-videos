// vozes-automaticas · 1.1 (D8) · Migração 006: série dona da voz, medidas e `voz_tentada_em`.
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

beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'gangoy-mig006-')) })
afterEach(() => {
  try { banco.close() } catch { /* já fechado */ }
  rmSync(dir, { recursive: true, force: true })
})

function abrir(dir_mig: string, arquivo = 'b.sqlite'): DatabaseSync {
  return abrir_banco(path.join(dir, arquivo), { dir_migrations: dir_mig, log: () => {} })
}

function inserir_voz(b: DatabaseSync, id: string, projeto_id: string | null): void {
  b.prepare(`INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, criada_em, projeto_id) VALUES (?, ?, 'desenhada', 'voz', 1, 1, ?)`).run(id, `Voz ${id}`, projeto_id)
}

describe('migração 006: vozes da série', () => {
  it('banco em uso migrado: vozes sem série e sem medidas, personagens sem tentativa, resto igual', () => {
    const dir_antigo = path.join(dir, 'ate-005')
    mkdirSync(dir_antigo)
    for (const n of readdirSync(DIR_MIGRATIONS).filter((n) => n < '006')) copyFileSync(path.join(DIR_MIGRATIONS, n), path.join(dir_antigo, n))
    banco = abrir(dir_antigo, 'uso.sqlite')
    const projeto = projeto_de_teste(banco)
    banco.prepare(`INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, criada_em, idioma) VALUES ('padrao-x', 'Padrão X', 'desenhada', 'd', 3, 1, 'pt'), ('u1', 'Minha', 'desenhada', 'd', 4, 2, NULL)`).run()
    banco.prepare(`INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, voz, criado_em) VALUES ('pe1', ?, 'Ana', 'x', 's', 'voxcpm/u1', 1)`).run(projeto)
    banco.close()

    banco = abrir(DIR_MIGRATIONS, 'uso.sqlite')
    const vozes = banco.prepare('SELECT id, nome, semente, idioma, projeto_id, medidas FROM vozes_locais ORDER BY id').all()
    expect(vozes).toEqual([
      { id: 'padrao-x', nome: 'Padrão X', semente: 3, idioma: 'pt', projeto_id: null, medidas: null },
      { id: 'u1', nome: 'Minha', semente: 4, idioma: null, projeto_id: null, medidas: null },
    ])
    expect(banco.prepare("SELECT nome, voz, voz_tentada_em FROM personagens WHERE id = 'pe1'").get()).toEqual({ nome: 'Ana', voz: 'voxcpm/u1', voz_tentada_em: null })
  })

  it('apagar a série deixa a voz dela sem dono e as outras intactas (007)', () => {
    banco = abrir(DIR_MIGRATIONS)
    const projeto = projeto_de_teste(banco)
    inserir_voz(banco, 'da-serie', projeto)
    inserir_voz(banco, 'do-usuario', null)
    excluir_projeto(banco, projeto)
    const ids = (banco.prepare('SELECT id FROM vozes_locais ORDER BY id').all() as { id: string }[]).map((l) => l.id)
    expect(ids).toEqual(['da-serie', 'do-usuario'])
    expect(banco.prepare("SELECT projeto_id FROM vozes_locais WHERE id = 'da-serie'").get()).toEqual({ projeto_id: null })
  })

  it('série inexistente é recusada pelo banco', () => {
    banco = abrir(DIR_MIGRATIONS)
    expect(() => inserir_voz(banco, 'x', 'nao-existe')).toThrow()
  })
})
