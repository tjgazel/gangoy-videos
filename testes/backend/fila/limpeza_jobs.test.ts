// fila-e-historico-jobs · 1.5 · Limpeza do histórico por idade (D8).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { aplicar_migracoes } from '../../../backend/nucleo/banco'
import { criar_servidor } from '../../../backend/nucleo/servidor'
import { limpar_jobs_antigos, vincular_barramento } from '../../../backend/fila/fila_jobs'
import { criar_barramento } from '../../../backend/nucleo/barramento_eventos'
import { criar_relogio_falso } from '../../apoio/relogio_falso'

const MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
const DIA = 24 * 60 * 60 * 1000
const T = 1_800_000_000_000
let dir: string
let banco: DatabaseSync

function inserir(id: string, status: string, finalizado_dias: number | null, criado_dias: number, referencia: string | null = null): void {
  banco
    .prepare("INSERT INTO jobs (id, nome, gpu, prioridade, status, criado_em, finalizado_em, referencia) VALUES (?, 'n', NULL, 'batch', ?, ?, ?, ?)")
    .run(id, status, T - criado_dias * DIA, finalizado_dias === null ? null : T - finalizado_dias * DIA, referencia)
}
function ids(): string[] {
  return (banco.prepare('SELECT id FROM jobs ORDER BY id').all() as { id: string }[]).map((l) => l.id)
}

beforeEach(() => {
  mkdirSync(path.join(__dirname, '..', '..', '.tmp'), { recursive: true })
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-limpeza-'))
  banco = new DatabaseSync(path.join(dir, 'b.sqlite'))
  banco.exec('PRAGMA foreign_keys = ON;')
  aplicar_migracoes(banco, MIGRATIONS)
})
afterEach(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

describe('limpar_jobs_antigos', () => {
  it('limpeza pelos prazos: só saem o concluído de 8 dias e o erro de 31 dias', () => {
    inserir('c8', 'concluido', 8, 8)
    inserir('c6', 'concluido', 6, 6)
    inserir('e31', 'erro', 31, 31, 'r:a')
    inserir('e31_novo', 'pendente', null, 1, 'r:a')
    inserir('e29', 'erro', 29, 29, 'r:b')
    inserir('e29_novo', 'pendente', null, 1, 'r:b')
    inserir('p40', 'pendente', null, 40)
    expect(limpar_jobs_antigos(banco, T).sort()).toEqual(['c8', 'e31'])
    expect(ids()).toEqual(['c6', 'e29', 'e29_novo', 'e31_novo', 'p40'])
  })

  it('o último erro da referência fica', () => {
    inserir('e40', 'erro', 40, 40, 'enredo:p1:ep_2_b1')
    expect(limpar_jobs_antigos(banco, T)).toEqual([])
    expect(ids()).toEqual(['e40'])
  })

  it('erro antigo sem referência sai; interrompido de 31 dias sai; executando fica', () => {
    inserir('e_sem', 'erro', 40, 40, null)
    inserir('i31', 'interrompido', 31, 31)
    inserir('i29', 'interrompido', 29, 29)
    inserir('x', 'executando', null, 90)
    expect(limpar_jobs_antigos(banco, T).sort()).toEqual(['e_sem', 'i31'])
    expect(ids()).toEqual(['i29', 'x'])
  })

  it('emite jobs_removidos com os ids', () => {
    const barramento = criar_barramento()
    vincular_barramento(banco, barramento)
    const eventos: { tipo: string; dados: unknown }[] = []
    barramento.assinar((tipo, dados) => { if (tipo === 'jobs_removidos') eventos.push({ tipo, dados }) })
    inserir('c8', 'concluido', 8, 8)
    limpar_jobs_antigos(banco, T)
    expect(eventos).toEqual([{ tipo: 'jobs_removidos', dados: { ids: ['c8'] } }])
  })
})

describe('boot do servidor', () => {
  it('um concluído antigo já some ao iniciar', async () => {
    const caminho = path.join(dir, 'srv.sqlite')
    const previo = new DatabaseSync(caminho)
    aplicar_migracoes(previo, MIGRATIONS)
    previo
      .prepare("INSERT INTO jobs (id, nome, gpu, prioridade, status, criado_em, finalizado_em) VALUES ('velho', 'n', NULL, 'batch', 'concluido', ?, ?)")
      .run(T - 9 * DIA, T - 8 * DIA)
    previo.close()
    const inst = criar_servidor({ caminho_banco: caminho, porta: 0, relogio: criar_relogio_falso(T) })
    try {
      await inst.iniciar()
      const l = inst.banco.prepare("SELECT id FROM jobs WHERE id = 'velho'").all()
      expect(l).toEqual([])
    } finally {
      await inst.parar()
    }
  })
})
