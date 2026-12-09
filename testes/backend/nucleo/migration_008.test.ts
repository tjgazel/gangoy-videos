// F3 · T-3.4 · Migration 008_job_referencia (spec: voz-tts — estado por cena):
//  - jobs.referencia (TEXT, NULL): correlação "voz:<projeto_id>:cena_<ordem>"
//    para o estado por cena refletir o status do job certo de cada cena
//  - job criado sem referencia → null (demais nomes de job seguem assim)
//  - re-aplicar as migrações é idempotente (sem erro)
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_job } from '../../../backend/fila/fila_jobs'

let dir: string
let arquivo: string
let banco: ReturnType<typeof abrir_banco>

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-f3-mig008-'))
  arquivo = path.join(dir, 'teste.sqlite')
  banco = abrir_banco(arquivo)
})

afterAll(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

type Coluna = { name: string; type: string; notnull: number }

function colunas(tabela: string): Coluna[] {
  return banco.prepare(`PRAGMA table_info(${tabela})`).all() as Coluna[]
}

function coluna(tabela: string, nome: string): Coluna | undefined {
  return colunas(tabela).find((c) => c.name === nome)
}

describe('F3 T-3.4 — migration 008_job_referencia', () => {
  it('coluna_referencia_exist: jobs.referencia TEXT NULL via PRAGMA', () => {
    const col = coluna('jobs', 'referencia')
    expect(col, 'jobs.referencia deve existir').toBeDefined()
    expect(col!.type.toUpperCase()).toBe('TEXT')
    expect(col!.notnull, 'coluna NULLável').toBe(0)
  })

  it('job_sem_referencia_e_null; com referencia é gravada', () => {
    const sem = criar_job(banco, { nome: 'render do teste' })
    expect(sem.referencia, 'job sem referencia → null').toBeNull()

    const com = criar_job(banco, { nome: 'sintetizar_voz', prioridade: 'batch', referencia: 'voz:p1:cena_2' })
    expect(com.referencia).toBe('voz:p1:cena_2')

    const relido = banco
      .prepare('SELECT referencia FROM jobs WHERE id = ?')
      .get(com.id) as { referencia: string | null }
    expect(relido.referencia).toBe('voz:p1:cena_2')
  })

  it('aplicacao_idempotente: abrir_banco duas vezes não duplica a coluna', () => {
    const segunda = abrir_banco(arquivo)
    try {
      expect(colunas('jobs').filter((c) => c.name === 'referencia')).toHaveLength(1)
      const linhas = segunda
        .prepare("SELECT nome FROM migrations WHERE nome = '008_job_referencia.sql'")
        .all() as Array<{ nome: string }>
      expect(linhas).toHaveLength(1)
    } finally {
      segunda.close()
    }
  })
})
