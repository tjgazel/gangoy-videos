// executor-jobs · 2.3a/2.3b · Cancelamento no `ExecutorJobs` (D-6): pendente sai da fila sem
// chamar o manipulador; executando recebe abort; job final ou inexistente → null. A corrida
// cancelar × concluir é decidida por um único UPDATE com guarda (só quem muda 1 linha emite).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_barramento } from '../../../backend/nucleo/barramento_eventos'
import { criar_executor } from '../../../backend/fila/executor_jobs'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { obter_job, vincular_barramento, type Job } from '../../../backend/fila/fila_jobs'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'

let dir: string
let banco: ReturnType<typeof abrir_banco>

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-cancelar-'))
  banco = abrir_banco(path.join(dir, 'teste.sqlite'))
})

afterEach(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

const proximo_ciclo = (): Promise<void> => new Promise((r) => setImmediate(r))
const GPUS = [{ vram_livre_gb: 10 }]

describe('cancelar job', () => {
  it('pendente: nunca chama o manipulador', async () => {
    const ctl = criar_manipulador_controlado()
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: ctl.manipulador }, gpus: GPUS })
    const a = executor.enfileirar({ nome: 'render_imagem' })
    const b = executor.enfileirar({ nome: 'render_imagem' })
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([a.id])
    const cancelado = executor.cancelar(b.id)
    expect(cancelado?.status).toBe('interrompido')
    expect(cancelado?.cancelado_em).not.toBeNull()
    // `aguardar` do pendente cancelado já resolve (estado final).
    expect((await executor.aguardar(b.id)).status).toBe('interrompido')
    ctl.resolver(a.id)
    await executor.aguardar(a.id)
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([a.id])
    expect(obter_job(banco, b.id)?.status).toBe('interrompido')
  })

  it('concluído: cancelar devolve null', async () => {
    const ctl = criar_manipulador_controlado()
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: ctl.manipulador }, gpus: GPUS })
    const a = executor.enfileirar({ nome: 'render_imagem' })
    ctl.resolver(a.id)
    expect((await executor.aguardar(a.id)).status).toBe('concluido')
    expect(executor.cancelar(a.id)).toBeNull()
    expect(obter_job(banco, a.id)?.status).toBe('concluido')
    expect(executor.cancelar('nao-existe')).toBeNull()
  })

  it('executando: manipulador recebe abort', async () => {
    const ctl = criar_manipulador_controlado()
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: ctl.manipulador }, gpus: GPUS })
    const a = executor.enfileirar({ nome: 'render_imagem' })
    const b = executor.enfileirar({ nome: 'render_imagem' })
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([a.id])
    const cancelado = executor.cancelar(a.id)
    expect(cancelado?.status).toBe('interrompido')
    expect(cancelado?.cancelado_em).not.toBeNull()
    expect(ctl.signals.get(a.id)?.aborted).toBe(true)
    const final_a = await executor.aguardar(a.id)
    expect(final_a.status).toBe('interrompido')
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([a.id, b.id])
    ctl.resolver(b.id)
    expect((await executor.aguardar(b.id)).status).toBe('concluido')
  })

  it('cancelar e concluir na mesma volta do event loop', async () => {
    const barramento = criar_barramento()
    vincular_barramento(banco, barramento)
    const ctl = criar_manipulador_controlado()
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: ctl.manipulador }, gpus: GPUS })
    const a = executor.enfileirar({ nome: 'render_imagem' })
    await proximo_ciclo()
    const terminais: Job[] = []
    barramento.assinar((tipo, dados) => {
      if (tipo !== 'job_atualizado') return
      const job = (dados as { job: Job }).job
      if (job.id === a.id && ['concluido', 'erro', 'interrompido'].includes(job.status)) terminais.push(job)
    })
    executor.cancelar(a.id)
    ctl.resolver(a.id)
    const final = await executor.aguardar(a.id)
    await proximo_ciclo()
    expect(final.status).toBe('interrompido')
    expect(final.cancelado_em).not.toBeNull()
    expect(obter_job(banco, a.id)?.status).toBe('interrompido')
    expect(terminais).toHaveLength(1)
    expect(terminais[0]?.status).toBe('interrompido')
  })
})
