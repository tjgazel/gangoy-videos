// projetos-e-cast · T-1.1 · Migrations 012 (cenas.duracao_s, cenas.prompt_visual) e
// 013 (personagens.genero, personagens.origem).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'

let dir: string
let arquivo: string
let banco: ReturnType<typeof abrir_banco>

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-mig012-'))
  arquivo = path.join(dir, 'teste.sqlite')
  banco = abrir_banco(arquivo)
  banco
    .prepare("INSERT INTO projetos (id, titulo, modelo, criado_em, atualizado_em) VALUES ('p1', 'P', 'm', 1, 1)")
    .run()
})

afterAll(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

function inserir_cena(ordem: number, duracao?: number): void {
  if (duracao === undefined) {
    banco
      .prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em) VALUES (?, 'p1', ?, 'd', 's', 1)")
      .run(`c${ordem}`, ordem)
  } else {
    banco
      .prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, duracao_s) VALUES (?, 'p1', ?, 'd', 's', 1, ?)")
      .run(`c${ordem}`, ordem, duracao)
  }
}

function inserir_personagem(id: string, extra = ''): void {
  banco
    .prepare(`INSERT INTO personagens (id, projeto_id, nome, descricao_visual, seed, criado_em${extra ? ', ' + extra.split('=')[0] : ''}) VALUES (?, 'p1', ?, '', 's', 1${extra ? ", '" + extra.split('=')[1] + "'" : ''})`)
    .run(id, id)
}

describe('migration 012 — duração da cena', () => {
  it('cena sem duracao_s fica com 5', () => {
    inserir_cena(1)
    const l = banco.prepare("SELECT duracao_s FROM cenas WHERE id = 'c1'").get() as { duracao_s: number }
    expect(l.duracao_s).toBe(5)
  })

  // visual-simples · migration 028: a faixa do banco passa a 3–12 (Ken Burns até 12 s).
  it('duracao_s fora de 3–12 falha no CHECK', () => {
    expect(() => inserir_cena(2, 13)).toThrow()
    expect(() => inserir_cena(3, 2)).toThrow()
    inserir_cena(4, 12)
  })

  it('cenas.prompt_visual existe e aceita nulo', () => {
    const l = banco.prepare("SELECT prompt_visual FROM cenas WHERE id = 'c1'").get() as { prompt_visual: string | null }
    expect(l.prompt_visual).toBeNull()
  })
})

describe('migration 013 — gênero e origem do personagem', () => {
  it('personagem sem as colunas novas: origem usuario e genero nulo', () => {
    inserir_personagem('ana')
    const l = banco.prepare("SELECT genero, origem FROM personagens WHERE id = 'ana'").get() as { genero: string | null; origem: string }
    expect(l.origem).toBe('usuario')
    expect(l.genero).toBeNull()
  })

  it('genero e origem inválidos falham no CHECK', () => {
    expect(() => inserir_personagem('g', 'genero=x')).toThrow()
    expect(() => inserir_personagem('o', 'origem=x')).toThrow()
    inserir_personagem('ok1', 'genero=feminino')
    inserir_personagem('ok2', 'origem=modelo')
  })

  it('reaplicar as migrations não dá erro', () => {
    const segunda = abrir_banco(arquivo)
    try {
      const n = segunda.prepare("SELECT COUNT(*) AS n FROM migrations WHERE nome LIKE '012_%' OR nome LIKE '013_%'").get() as { n: number }
      expect(n.n).toBe(2)
    } finally {
      segunda.close()
    }
  })
})
