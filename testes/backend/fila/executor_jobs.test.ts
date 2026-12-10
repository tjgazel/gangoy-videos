// executor-jobs · 2.2b/2.2c · `ExecutorJobs` (D-6): um worker por chave de recurso, série na
// mesma GPU, `aguardar`, e a regra de concorrência (sem await entre `proximo_pendente` e a
// marcação 'executando'; `workers.delete` síncrono junto da checagem de "sem pendente").
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_barramento } from '../../../backend/nucleo/barramento_eventos'
import { criar_executor } from '../../../backend/fila/executor_jobs'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { criar_relogio_falso } from '../../apoio/relogio_falso'
import { criar_job, listar_jobs, marcar_executando, obter_job, vincular_barramento, type Job } from '../../../backend/fila/fila_jobs'
import type { ManipuladorJob } from '../../../backend/fila/ciclo_job'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'

let dir: string
let banco: ReturnType<typeof abrir_banco>

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-executor-'))
  banco = abrir_banco(path.join(dir, 'teste.sqlite'))
})

afterEach(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

const proximo_ciclo = (): Promise<void> => new Promise((r) => setImmediate(r))
const gpu = (vram_livre_gb: number): { nome: string; vram_total_gb: number; vram_livre_gb: number } => ({
  nome: 'NVIDIA',
  vram_total_gb: 24,
  vram_livre_gb,
})

describe('ExecutorJobs', () => {
  it('série na mesma GPU', async () => {
    const ctl = criar_manipulador_controlado()
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: ctl.manipulador }, gpus: [gpu(10)] })
    const j1 = executor.enfileirar({ nome: 'render_imagem' })
    const j2 = executor.enfileirar({ nome: 'render_imagem' })
    expect(j1.gpu).toBe('comfyui')
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([j1.id])
    expect(obter_job(banco, j2.id)?.status).toBe('pendente')
    ctl.resolver(j1.id)
    await executor.aguardar(j1.id)
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([j1.id, j2.id])
    ctl.resolver(j2.id)
    await executor.aguardar(j2.id)
  })

  it('aguardar resolve no estado final', async () => {
    const ctl = criar_manipulador_controlado()
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: ctl.manipulador }, gpus: [gpu(10)] })
    const j1 = executor.enfileirar({ nome: 'render_imagem' })
    const j2 = executor.enfileirar({ nome: 'render_imagem' })
    ctl.resolver(j1.id)
    const espera2 = executor.aguardar(j2.id)
    ctl.resolver(j2.id)
    const final: Job = await espera2
    expect(final.status).toBe('concluido')
    expect(final.progresso).toBe(100)
    // Job já concluído: resolve na hora, sem depender do worker.
    let resolvido = false
    const ja = executor.aguardar(j1.id).then((j) => {
      resolvido = true
      return j
    })
    await Promise.resolve()
    await Promise.resolve()
    expect(resolvido).toBe(true)
    expect((await ja).status).toBe('concluido')
  })

  it('o job sai de pendente para executando já dentro de enfileirar (sem await no meio)', () => {
    const ctl = criar_manipulador_controlado()
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: ctl.manipulador }, gpus: [gpu(10)] })
    const j1 = executor.enfileirar({ nome: 'render_imagem' })
    // Síncrono: nenhum microtask rodou ainda e o worker já marcou o job.
    expect(obter_job(banco, j1.id)?.status).toBe('executando')
    expect(ctl.iniciados).toEqual([j1.id])
    const j2 = executor.enfileirar({ nome: 'render_imagem' })
    expect(obter_job(banco, j2.id)?.status).toBe('pendente')
    ctl.resolver(j1.id)
    ctl.resolver(j2.id)
    return executor.aguardar(j2.id)
  })

  it('enfileirar logo depois que o worker esvazia a fila ainda acha worker', async () => {
    const ctl = criar_manipulador_controlado()
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: ctl.manipulador }, gpus: [gpu(10)] })
    const j1 = executor.enfileirar({ nome: 'render_imagem' })
    const espera1 = executor.aguardar(j1.id)
    ctl.resolver(j1.id)
    // Continua no primeiro microtask após o worker ver a fila vazia.
    await espera1
    const j2 = executor.enfileirar({ nome: 'render_imagem' })
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([j1.id, j2.id])
    ctl.resolver(j2.id)
    expect((await executor.aguardar(j2.id)).status).toBe('concluido')
  })

  it('nunca 2 executando no mesmo recurso e nenhum pendente sem worker (enfileirar intercalado)', async () => {
    const barramento = criar_barramento()
    vincular_barramento(banco, barramento)
    let pico = 0
    barramento.assinar((tipo) => {
      if (tipo !== 'job_atualizado') return
      const executando = listar_jobs(banco).filter((j) => j.status === 'executando' && j.gpu === '0').length
      pico = Math.max(pico, executando)
    })
    // Termina depois de alguns microtasks: o fim de um job cai entre enfileiramentos.
    const rapido: ManipuladorJob = async ({ parametros }) => {
      const passos = (parametros as { passos: number }).passos
      for (let i = 0; i < passos; i++) await Promise.resolve()
    }
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: rapido }, gpus: [gpu(10)] })
    const ids: string[] = []
    for (let i = 0; i < 30; i++) {
      ids.push(executor.enfileirar({ nome: 'render_imagem', parametros: { passos: i % 4 } }).id)
      // Intercala: às vezes no mesmo tick, às vezes depois de microtasks ou de um ciclo inteiro.
      for (let k = 0; k < i % 5; k++) await Promise.resolve()
      if (i % 7 === 0) await proximo_ciclo()
    }
    const finais = await Promise.all(ids.map((id) => executor.aguardar(id)))
    expect(finais.every((j) => j.status === 'concluido')).toBe(true)
    expect(pico).toBe(1)
    // Depois de tudo ocioso, um novo enfileirar ainda acha worker.
    await proximo_ciclo()
    const tardio = executor.enfileirar({ nome: 'render_imagem', parametros: { passos: 1 } })
    expect((await executor.aguardar(tardio.id)).status).toBe('concluido')
  })

  it('paralelo entre GPUs', async () => {
    const ctl = criar_manipulador_controlado()
    const executor = criar_executor({
      banco,
      relogio: relogio_real,
      manipuladores: { render_imagem: ctl.manipulador, sintetizar_voz: ctl.manipulador },
      gpus: [gpu(20), gpu(8)],
    })
    const img = executor.enfileirar({ nome: 'render_imagem' })
    const voz = executor.enfileirar({ nome: 'sintetizar_voz' })
    expect(img.gpu).toBe('comfyui')
    expect(voz.gpu).toBe('1')
    await proximo_ciclo()
    expect([...ctl.iniciados].sort()).toEqual([img.id, voz.id].sort())
    expect(obter_job(banco, img.id)?.status).toBe('executando')
    expect(obter_job(banco, voz.id)?.status).toBe('executando')
    ctl.resolver(img.id)
    ctl.resolver(voz.id)
    await Promise.all([executor.aguardar(img.id), executor.aguardar(voz.id)])
  })

  it('interativo antes de batch', async () => {
    const ctl = criar_manipulador_controlado()
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: ctl.manipulador }, gpus: [gpu(10)] })
    const a = executor.enfileirar({ nome: 'render_imagem', prioridade: 'batch' })
    const b = executor.enfileirar({ nome: 'render_imagem', prioridade: 'batch' })
    const c = executor.enfileirar({ nome: 'render_imagem', prioridade: 'interativo' })
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([a.id])
    ctl.resolver(a.id)
    await executor.aguardar(a.id)
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([a.id, c.id])
    ctl.resolver(c.id)
    await executor.aguardar(c.id)
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([a.id, c.id, b.id])
    ctl.resolver(b.id)
    await executor.aguardar(b.id)
  })

  it('nome sem manipulador', async () => {
    const ctl = criar_manipulador_controlado()
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { gerar_enredo: ctl.manipulador }, gpus: [gpu(10)] })
    const ruim = executor.enfileirar({ nome: 'inexistente' })
    const bom = executor.enfileirar({ nome: 'gerar_enredo' })
    expect(ruim.gpu).toBeNull()
    expect(bom.gpu).toBeNull()
    const final = await executor.aguardar(ruim.id)
    expect(final.status).toBe('erro')
    expect(final.mensagem).toContain('inexistente')
    expect(final.mensagem).toMatch(/manipulador/i)
    expect(final.sugestao).toBeTruthy()
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([bom.id])
    ctl.resolver(bom.id)
    expect((await executor.aguardar(bom.id)).status).toBe('concluido')
  })

  it('retomar um job com erro reexecuta com os mesmos parametros e termina concluido sem mensagem nem sugestao', async () => {
    const recebidos: unknown[] = []
    let tentativas = 0
    const manipulador: ManipuladorJob = async ({ parametros }) => {
      recebidos.push(parametros)
      tentativas++
      if (tentativas === 1) throw new Error('falha simulada')
    }
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: manipulador }, gpus: [gpu(10)] })
    const j1 = executor.enfileirar({ nome: 'render_imagem', parametros: { passos: 3 } })
    const falhou = await executor.aguardar(j1.id)
    expect(falhou.status).toBe('erro')
    expect(falhou.mensagem).toBeTruthy()
    expect(executor.retomar(j1.id)).not.toBeNull()
    const final = await executor.aguardar(j1.id)
    expect(final.status).toBe('concluido')
    expect(recebidos).toEqual([{ passos: 3 }, { passos: 3 }])
    expect(final.mensagem).toBeNull()
    expect(final.sugestao).toBeNull()
  })

  it('grava finalizado_em com o relógio do executor ao concluir e ao falhar; retomar zera', async () => {
    const T = 1_700_000_000_000
    const relogio = criar_relogio_falso(T)
    let falhar = true
    const manipulador: ManipuladorJob = async () => {
      if (falhar) throw new Error('falha simulada')
    }
    const executor = criar_executor({ banco, relogio, manipuladores: { render_imagem: manipulador }, gpus: [gpu(10)] })
    const ok = executor.enfileirar({ nome: 'render_imagem' })
    expect((await executor.aguardar(ok.id)).finalizado_em).toBe(T)
    const ruim = executor.enfileirar({ nome: 'render_imagem' })
    const falhou = await executor.aguardar(ruim.id)
    expect(falhou.status).toBe('erro')
    expect(falhou.finalizado_em).toBe(T)
    falhar = false
    const retomado = executor.retomar(ruim.id)
    expect(retomado?.finalizado_em).toBeNull()
  })
  // kits-e-motores · 3.4 · D7: o início do job (iniciado_em) entra nas médias por placa.
  it('grava iniciado_em com o relógio do executor ao iniciar', async () => {
    const T = 1_700_000_000_000
    const executor = criar_executor({ banco, relogio: criar_relogio_falso(T), manipuladores: { render_imagem: async () => {} }, gpus: [gpu(10)] })
    const job = executor.enfileirar({ nome: 'render_imagem' })
    expect(job.iniciado_em).toBeNull()
    expect((await executor.aguardar(job.id)).iniciado_em).toBe(T)
  })

  it('marcar_executando grava iniciado_em no mesmo UPDATE', () => {
    const job = criar_job(banco, { nome: 'render_imagem' })
    const marcado: Job | null = marcar_executando(banco, job.id, 1234)
    expect(marcado?.status).toBe('executando')
    expect(marcado?.iniciado_em).toBe(1234)
  })
})
