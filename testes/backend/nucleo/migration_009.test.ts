// executor-jobs · 1.5 · Migration 009 e funções novas da fila (D-4).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_barramento } from '../../../backend/nucleo/barramento_eventos'
import {
  atualizar_progresso,
  criar_job,
  falhar_job,
  marcar_executando,
  obter_job,
  proximo_pendente,
  retomar_job,
  vincular_barramento,
} from '../../../backend/fila/fila_jobs'

let dir: string
let banco: ReturnType<typeof abrir_banco>

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-mig009-'))
  banco = abrir_banco(path.join(dir, 'teste.sqlite'))
})

afterAll(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

type Coluna = { name: string; type: string; notnull: number; dflt_value: string | null }

describe('migration 009_jobs_execucao', () => {
  it('009 adiciona progresso/etapa/projeto_id/cancelado_em/parametros', () => {
    const cols = banco.prepare('PRAGMA table_info(jobs)').all() as Coluna[]
    const por_nome = (n: string): Coluna | undefined => cols.find((c) => c.name === n)
    expect(por_nome('progresso')?.type.toUpperCase()).toBe('INTEGER')
    expect(por_nome('progresso')?.notnull).toBe(1)
    expect(por_nome('progresso')?.dflt_value).toBe('0')
    for (const n of ['etapa', 'projeto_id', 'parametros']) {
      expect(por_nome(n)?.type.toUpperCase(), n).toBe('TEXT')
      expect(por_nome(n)?.notnull, n).toBe(0)
    }
    expect(por_nome('cancelado_em')?.type.toUpperCase()).toBe('INTEGER')
    expect(por_nome('cancelado_em')?.notnull).toBe(0)
  })

  it('criar_job grava projeto_id, referencia e parametros JSON', () => {
    const job = criar_job(banco, {
      nome: 'render_imagem',
      projeto_id: 'p1',
      referencia: 'imagem:p1:cena_1',
      parametros: { ordem: 1, extra: ['a'] },
    })
    expect(job.projeto_id).toBe('p1')
    expect(job.referencia).toBe('imagem:p1:cena_1')
    expect(job.progresso).toBe(0)
    expect(job.etapa).toBeNull()
    expect(job.cancelado_em).toBeNull()
    const bruto = banco.prepare('SELECT parametros FROM jobs WHERE id = ?').get(job.id) as { parametros: string }
    expect(JSON.parse(bruto.parametros)).toEqual({ ordem: 1, extra: ['a'] })
    expect(criar_job(banco, { nome: 'x' }).parametros).toBeNull()
  })

  it('atualizar_progresso persiste e anuncia', () => {
    const barramento = criar_barramento()
    vincular_barramento(banco, barramento)
    const vistos: Array<{ progresso: number; etapa: string | null }> = []
    barramento.assinar((tipo, dados) => {
      if (tipo === 'job_atualizado') {
        const { job } = dados as { job: { progresso: number; etapa: string | null } }
        vistos.push({ progresso: job.progresso, etapa: job.etapa })
      }
    })
    const job = criar_job(banco, { nome: 'render_imagem' })
    vistos.length = 0
    const atualizado = atualizar_progresso(banco, job.id, 40, 'Gerando imagem')
    expect(atualizado?.progresso).toBe(40)
    expect(obter_job(banco, job.id)?.etapa).toBe('Gerando imagem')
    expect(vistos).toEqual([{ progresso: 40, etapa: 'Gerando imagem' }])
    expect(atualizar_progresso(banco, 'inexistente', 1)).toBeNull()
  })

  it('proximo_pendente(chave) respeita interativo antes de batch e filtra a GPU', () => {
    const b = abrir_banco(path.join(dir, 'fila.sqlite'))
    try {
      const batch0 = criar_job(b, { nome: 'a', gpu: '0', prioridade: 'batch' })
      const batch0b = criar_job(b, { nome: 'b', gpu: '0', prioridade: 'batch' })
      const inter0 = criar_job(b, { nome: 'c', gpu: '0', prioridade: 'interativo' })
      const gpu1 = criar_job(b, { nome: 'd', gpu: '1', prioridade: 'batch' })
      const comp = criar_job(b, { nome: 'e', gpu: null, prioridade: 'batch' })

      expect(proximo_pendente(b, '0')?.id).toBe(inter0.id)
      expect(proximo_pendente(b, '1')?.id).toBe(gpu1.id)
      expect(proximo_pendente(b, 'compartilhada')?.id).toBe(comp.id)
      marcar_executando(b, inter0.id)
      expect(proximo_pendente(b, '0')?.id).toBe(batch0.id)
      marcar_executando(b, batch0.id)
      expect(proximo_pendente(b, '0')?.id).toBe(batch0b.id)
      marcar_executando(b, batch0b.id)
      expect(proximo_pendente(b, '0')).toBeNull()
    } finally {
      b.close()
    }
  })

  it('retomar_job limpa cancelado_em, mensagem e progresso', () => {
    const job = criar_job(banco, { nome: 'render_video' })
    marcar_executando(banco, job.id)
    atualizar_progresso(banco, job.id, 60, 'Gerando vídeo')
    banco.prepare("UPDATE jobs SET status = 'interrompido', cancelado_em = 123 WHERE id = ?").run(job.id)
    falhar_job(banco, job.id, 'falhou', 'tente de novo', Date.now())
    banco.prepare("UPDATE jobs SET status = 'interrompido', cancelado_em = 123 WHERE id = ?").run(job.id)

    const novo = retomar_job(banco, job.id)
    expect(novo?.status).toBe('pendente')
    expect(novo?.cancelado_em).toBeNull()
    expect(novo?.mensagem).toBeNull()
    expect(novo?.sugestao).toBeNull()
    expect(novo?.progresso).toBe(0)
    expect(novo?.etapa).toBeNull()
  })
})
