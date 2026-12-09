// executor-jobs · 2.5 · Rotas da fila em `rotas/jobs.ts` (D-8): cancelar (200/409/404) e as
// transições manuais do F0 (`/iniciar` e `/concluir`) removidas — quem executa é o executor.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { criar_job } from '../../../backend/fila/fila_jobs'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'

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
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rotas-jobs-'))
  ctl = criar_manipulador_controlado()
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sem_gpu,
    manipuladores: { teste: ctl.manipulador },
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
  status: string
  cancelado_em: number | null
  finalizado_em: number | null
}

const post = (rota: string, corpo?: unknown): Promise<Response> =>
  fetch(`${base}${rota}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })

describe('rotas da fila', () => {
  it('POST /api/jobs enfileira no executor e o job executa', async () => {
    const criar = await post('/api/jobs', { nome: 'teste' })
    expect(criar.status).toBe(201)
    const { job } = (await criar.json()) as { job: JobApi }
    expect(ctl.iniciados).toEqual([job.id])
    ctl.resolver(job.id)
    expect((await inst.executor.aguardar(job.id)).status).toBe('concluido')
  })

  it('GET /api/jobs inclui finalizado_em (NULL ativo, número depois de concluir)', async () => {
    const { job } = (await (await post('/api/jobs', { nome: 'teste' })).json()) as { job: JobApi }
    const ler = async (): Promise<JobApi> =>
      ((await (await fetch(`${base}/api/jobs`)).json()) as { jobs: JobApi[] }).jobs.find((j) => j.id === job.id) as JobApi
    expect((await ler()).finalizado_em).toBeNull()
    ctl.resolver(job.id)
    await inst.executor.aguardar(job.id)
    expect(typeof (await ler()).finalizado_em).toBe('number')
  })

  it('cancelar executando → 200 e interrompido', async () => {
    const { job } = (await (await post('/api/jobs', { nome: 'teste' })).json()) as { job: JobApi }
    const res = await post(`/api/jobs/${job.id}/cancelar`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { job: JobApi }
    expect(corpo.job.status).toBe('interrompido')
    expect(corpo.job.cancelado_em).not.toBeNull()
    expect(ctl.signals.get(job.id)?.aborted).toBe(true)
    await inst.executor.aguardar(job.id)
  })

  it('cancelar concluído → 409 com mensagem em pt-BR', async () => {
    const { job } = (await (await post('/api/jobs', { nome: 'teste' })).json()) as { job: JobApi }
    ctl.resolver(job.id)
    await inst.executor.aguardar(job.id)
    const res = await post(`/api/jobs/${job.id}/cancelar`)
    expect(res.status).toBe(409)
    const corpo = (await res.json()) as { erro: string }
    expect(corpo.erro).toMatch(/cancelar/i)
    expect(corpo.erro).toMatch(/execução/)
  })

  it('cancelar inexistente → 404', async () => {
    const res = await post('/api/jobs/nao-existe/cancelar')
    expect(res.status).toBe(404)
  })

  it('retomar concluído → 409 com mensagem em pt-BR e o job continua concluido', async () => {
    const { job } = (await (await post('/api/jobs', { nome: 'teste' })).json()) as { job: JobApi }
    ctl.resolver(job.id)
    await inst.executor.aguardar(job.id)
    const res = await post(`/api/jobs/${job.id}/retomar`)
    expect(res.status).toBe(409)
    const corpo = (await res.json()) as { erro: string }
    expect(corpo.erro).toMatch(/retomar/i)
    expect(corpo.erro).toMatch(/interrompidos ou com erro/)
    const lista = (await (await fetch(`${base}/api/jobs`)).json()) as { jobs: JobApi[] }
    expect(lista.jobs.find((j) => j.id === job.id)?.status).toBe('concluido')
  })

  it('/iniciar e /concluir não existem mais', async () => {
    const { job } = (await (await post('/api/jobs', { nome: 'teste' })).json()) as { job: JobApi }
    expect((await post(`/api/jobs/${job.id}/iniciar`)).status).toBe(404)
    expect((await post(`/api/jobs/${job.id}/concluir`)).status).toBe(404)
    ctl.resolver(job.id)
    await inst.executor.aguardar(job.id)
  })
})

// fila-e-historico-jobs · 1.2 · Descartar um job finalizado e limpar os concluídos.
describe('descartar e limpar jobs', () => {
  // Cria direto no banco (sem acordar o executor) já no status desejado.
  const semear = (status: string): string => {
    const job = criar_job(inst.banco, { nome: 'teste' })
    inst.banco.prepare('UPDATE jobs SET status = ? WHERE id = ?').run(status, job.id)
    return job.id
  }
  const listar = async (): Promise<JobApi[]> =>
    ((await (await fetch(`${base}/api/jobs`)).json()) as { jobs: JobApi[] }).jobs
  const apagar = (rota: string): Promise<Response> => fetch(`${base}${rota}`, { method: 'DELETE' })

  it('apagar job com erro → 200 e some da lista; executando → 409 em pt-BR', async () => {
    const com_erro = semear('erro')
    const executando = semear('executando')
    const res = await apagar(`/api/jobs/${com_erro}`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect((await listar()).some((j) => j.id === com_erro)).toBe(false)

    const res2 = await apagar(`/api/jobs/${executando}`)
    expect(res2.status).toBe(409)
    const corpo = (await res2.json()) as { erro: string }
    expect(corpo.erro).toMatch(/pendentes ou em execução/)
    expect((await listar()).some((j) => j.id === executando)).toBe(true)
  })

  it('apagar id inexistente → 404', async () => {
    const res = await apagar('/api/jobs/nao-existe')
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ erro: 'Job não encontrado.' })
  })

  it('limpar concluídos → { removidos: 3 } e sobram só o pendente e o erro', async () => {
    semear('concluido'); semear('concluido'); semear('concluido')
    const pendente = semear('pendente')
    const erro = semear('erro')
    const res = await apagar('/api/jobs?status=concluido')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ removidos: 3 })
    expect((await listar()).map((j) => j.id).sort()).toEqual([pendente, erro].sort())
  })

  it('limpar sem status ou com status inválido → 400 em pt-BR', async () => {
    for (const rota of ['/api/jobs', '/api/jobs?status=erro']) {
      const res = await apagar(rota)
      expect(res.status).toBe(400)
      expect(((await res.json()) as { erro: string }).erro).toMatch(/concluido/)
    }
  })

  it('emite jobs_removidos com os ids nas duas rotas (e nada quando não remove)', async () => {
    const eventos: Array<{ tipo: string; dados: unknown }> = []
    inst.barramento.assinar((tipo, dados) => { if (tipo === 'jobs_removidos') eventos.push({ tipo, dados }) })
    const um = semear('interrompido')
    const c1 = semear('concluido')
    const c2 = semear('concluido')
    await apagar(`/api/jobs/${um}`)
    await apagar('/api/jobs?status=concluido')
    await apagar('/api/jobs?status=concluido') // nada a remover → sem evento
    await apagar(`/api/jobs/${semear('pendente')}`) // 409 → sem evento
    expect(eventos).toHaveLength(2)
    expect(eventos[0].dados).toEqual({ ids: [um] })
    const ids = (eventos[1].dados as { ids: string[] }).ids
    expect([...ids].sort()).toEqual([c1, c2].sort())
  })
})
