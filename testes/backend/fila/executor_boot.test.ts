// executor-jobs · 2.4a/2.4b/2.4c · Executor no servidor (D-1, D-6): `DepsServidor.manipuladores`,
// `InstanciaServidor.executor`, boot (`iniciar`), retomar pela rota e `parar()` que aborta o
// job em execução antes de fechar o banco.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { criar_job, marcar_executando, obter_job } from '../../../backend/fila/fila_jobs'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import type { ManipuladorJob } from '../../../backend/fila/ciclo_job'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'

let dir: string
let caminho_banco: string
let inst: InstanciaServidor | null

// Sem GPU: o executor não chama nvidia-smi e tudo vai para o recurso 'compartilhada'.
const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-boot-'))
  caminho_banco = path.join(dir, 'gangoy.sqlite')
  inst = null
})

afterEach(async () => {
  if (inst) await inst.parar().catch(() => undefined)
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

const proximo_ciclo = (): Promise<void> => new Promise((r) => setImmediate(r))

describe('executor no servidor', () => {
  it('job executando no banco vira interrompido no iniciar()', async () => {
    const antes = abrir_banco(caminho_banco)
    const job = criar_job(antes, { nome: 'teste' })
    marcar_executando(antes, job.id)
    antes.close()
    const teste: ManipuladorJob = async () => undefined
    inst = criar_servidor({ caminho_banco, porta: 0, fonte_recursos: fonte_sem_gpu, manipuladores: { teste } })
    await inst.iniciar()
    expect(obter_job(inst.banco, job.id)?.status).toBe('interrompido')
  })

  it('pendente no banco executa no boot', async () => {
    const antes = abrir_banco(caminho_banco)
    const job = criar_job(antes, { nome: 'teste' })
    antes.close()
    let chamadas = 0
    const teste: ManipuladorJob = async () => {
      chamadas++
    }
    inst = criar_servidor({ caminho_banco, porta: 0, fonte_recursos: fonte_sem_gpu, manipuladores: { teste } })
    expect(inst.executor).toBeDefined()
    await inst.iniciar()
    const final = await inst.executor.aguardar(job.id)
    expect(final.status).toBe('concluido')
    expect(chamadas).toBe(1)
  })

  it('POST /api/jobs/:id/retomar reexecuta com os mesmos parametros e conclui', async () => {
    const ctl = criar_manipulador_controlado()
    const recebidos: unknown[] = []
    const teste: ManipuladorJob = async (apoio) => {
      recebidos.push(apoio.parametros)
      apoio.reportar(40, 'Meio do caminho')
      await ctl.manipulador(apoio)
    }
    inst = criar_servidor({ caminho_banco, porta: 0, fonte_recursos: fonte_sem_gpu, manipuladores: { teste } })
    await inst.iniciar()
    const job = inst.executor.enfileirar({ nome: 'teste', parametros: { a: 1 } })
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([job.id])
    expect(inst.executor.cancelar(job.id)?.status).toBe('interrompido')
    await inst.executor.aguardar(job.id)
    const cancelado = obter_job(inst.banco, job.id)
    expect(cancelado?.cancelado_em).not.toBeNull()
    expect(cancelado?.progresso).toBe(40)

    const resposta = await fetch(`http://127.0.0.1:${inst.porta}/api/jobs/${job.id}/retomar`, { method: 'POST' })
    expect(resposta.status).toBe(200)
    const { job: retomado } = (await resposta.json()) as { job: { status: string; progresso: number; etapa: string | null; cancelado_em: number | null } }
    expect(retomado.progresso).toBe(0)
    expect(retomado.etapa).toBeNull()
    expect(retomado.cancelado_em).toBeNull()
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([job.id, job.id])
    expect(recebidos).toEqual([{ a: 1 }, { a: 1 }])
    ctl.resolver(job.id)
    const final = await inst.executor.aguardar(job.id)
    expect(final.status).toBe('concluido')
    expect(final.cancelado_em).toBeNull()
    expect(final.mensagem).toBeNull()
    expect(final.progresso).toBe(100)

    const inexistente = await fetch(`http://127.0.0.1:${inst.porta}/api/jobs/nao-existe/retomar`, { method: 'POST' })
    expect(inexistente.status).toBe(404)
  })

  it('parar() aborta o executando e o deixa interrompido antes de fechar o banco', async () => {
    const ctl = criar_manipulador_controlado()
    const servidor = criar_servidor({ caminho_banco, porta: 0, fonte_recursos: fonte_sem_gpu, manipuladores: { teste: ctl.manipulador } })
    await servidor.iniciar()
    const job = servidor.executor.enfileirar({ nome: 'teste' })
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([job.id])
    await expect(servidor.parar()).resolves.toBeUndefined()
    expect(ctl.signals.get(job.id)?.aborted).toBe(true)
    const depois = abrir_banco(caminho_banco)
    try {
      expect(obter_job(depois, job.id)?.status).toBe('interrompido')
    } finally {
      depois.close()
    }
  })

  it('parar() sem job em execução não lança', async () => {
    const servidor = criar_servidor({ caminho_banco, porta: 0, fonte_recursos: fonte_sem_gpu, manipuladores: {} })
    await servidor.iniciar()
    await expect(servidor.parar()).resolves.toBeUndefined()
  })
})
