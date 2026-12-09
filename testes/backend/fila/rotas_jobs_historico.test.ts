// fila-e-historico-jobs · 1.3 · Histórico paginado: `GET /api/jobs/historico` (50 por página,
// do mais novo para o mais antigo, filtro por situação e 400 em pt-BR). Banco temporário.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { criar_job } from '../../../backend/fila/fila_jobs'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'

const TOKEN = 'token-de-teste'

let dir: string
let inst: InstanciaServidor
let base: string
let ctl: ReturnType<typeof criar_manipulador_controlado>

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rotas-historico-'))
  ctl = criar_manipulador_controlado()
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sem_gpu,
    manipuladores: { teste: ctl.manipulador },
    seguranca: { token: TOKEN, origens: [] },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})

afterEach(async () => {
  await inst.parar()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

interface JobApi {
  id: string
  nome: string
  status: string
  criado_em: number
}

interface RespostaHistorico {
  jobs: JobApi[]
  total: number
  pagina: number
  por_pagina: number
}

const get = (rota: string): Promise<Response> =>
  fetch(`${base}${rota}`, { headers: { 'X-Gangoy-Token': TOKEN } })

// Semeia `quantidade` jobs com `criado_em` crescente (job i tem criado_em = 1000 + i).
function semear(quantidade: number): string[] {
  const ids: string[] = []
  for (let i = 0; i < quantidade; i++) {
    const job = criar_job(inst.banco, { nome: `job-${i}` })
    inst.banco.prepare('UPDATE jobs SET criado_em = ? WHERE id = ?').run(1000 + i, job.id)
    ids.push(job.id)
  }
  return ids
}

describe('GET /api/jobs/historico', () => {
  it('páginas de 50: página 1 traz os 50 mais novos e página 3 os 20 mais antigos', async () => {
    const ids = semear(120)

    const pagina1 = (await (await get('/api/jobs/historico?pagina=1')).json()) as RespostaHistorico
    expect(pagina1.total).toBe(120)
    expect(pagina1.por_pagina).toBe(50)
    expect(pagina1.pagina).toBe(1)
    expect(pagina1.jobs).toHaveLength(50)
    expect(pagina1.jobs[0].id).toBe(ids[119])
    expect(pagina1.jobs[49].id).toBe(ids[70])

    const pagina3 = (await (await get('/api/jobs/historico?pagina=3')).json()) as RespostaHistorico
    expect(pagina3.total).toBe(120)
    expect(pagina3.por_pagina).toBe(50)
    expect(pagina3.pagina).toBe(3)
    expect(pagina3.jobs).toHaveLength(20)
    expect(pagina3.jobs[0].id).toBe(ids[19])
    expect(pagina3.jobs[19].id).toBe(ids[0])
  })

  it('sem pagina usa a página 1', async () => {
    const ids = semear(3)
    const corpo = (await (await get('/api/jobs/historico')).json()) as RespostaHistorico
    expect(corpo.pagina).toBe(1)
    expect(corpo.jobs.map((j) => j.id)).toEqual([ids[2], ids[1], ids[0]])
  })

  it('status=erro traz só os 3 com erro e total 3', async () => {
    const ids = semear(63)
    for (let i = 0; i < 60; i++) {
      inst.banco.prepare("UPDATE jobs SET status = 'concluido' WHERE id = ?").run(ids[i])
    }
    for (let i = 60; i < 63; i++) {
      inst.banco.prepare("UPDATE jobs SET status = 'erro' WHERE id = ?").run(ids[i])
    }

    const corpo = (await (await get('/api/jobs/historico?status=erro')).json()) as RespostaHistorico
    expect(corpo.total).toBe(3)
    expect(corpo.jobs).toHaveLength(3)
    expect(corpo.jobs.every((j) => j.status === 'erro')).toBe(true)
  })

  it('pagina=0, pagina=abc e status=xyz → 400 em pt-BR', async () => {
    for (const rota of ['/api/jobs/historico?pagina=0', '/api/jobs/historico?pagina=abc', '/api/jobs/historico?status=xyz']) {
      const res = await get(rota)
      expect(res.status).toBe(400)
      const corpo = (await res.json()) as { erro: string }
      expect(typeof corpo.erro).toBe('string')
      expect(corpo.erro.length).toBeGreaterThan(0)
    }
  })

  it('sem o token → 401', async () => {
    const res = await fetch(`${base}/api/jobs/historico`)
    expect(res.status).toBe(401)
  })
})
