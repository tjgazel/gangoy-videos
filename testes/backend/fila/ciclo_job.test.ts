// executor-jobs · 2.1 · `executar_como_job` (D-5): ciclo de vida único com progresso,
// falha estruturada, interrupção por abort e estado final que não sobrescreve interrompido.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_barramento } from '../../../backend/nucleo/barramento_eventos'
import { executar_como_job } from '../../../backend/fila/ciclo_job'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { relogio_real } from '../../../backend/nucleo/relogio'
import {
  ao_fechar_aplicacao,
  criar_job,
  listar_jobs,
  obter_job,
  vincular_barramento,
  type Job,
} from '../../../backend/fila/fila_jobs'

let dir: string
let banco: ReturnType<typeof abrir_banco>
const vistos: Job[] = []

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-ciclo-'))
  banco = abrir_banco(path.join(dir, 'teste.sqlite'))
  const barramento = criar_barramento()
  vincular_barramento(banco, barramento)
  barramento.assinar((tipo, dados) => {
    if (tipo === 'job_atualizado') vistos.push((dados as { job: Job }).job)
  })
})

afterAll(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

const ctx = (): { banco: typeof banco; relogio: typeof relogio_real } => ({ banco, relogio: relogio_real })

describe('executar_como_job', () => {
  it("reportar(40,'Gerando imagem') persiste e emite; conclusão com 100", async () => {
    const job = criar_job(banco, { nome: 'render_imagem', parametros: { ordem: 1 } })
    vistos.length = 0
    let progresso_no_meio: number | undefined
    let parametros_vistos: unknown
    const final = await executar_como_job(ctx(), { job_id: job.id, signal: new AbortController().signal }, async (apoio) => {
      parametros_vistos = apoio.parametros
      expect(apoio.job.status).toBe('executando')
      apoio.reportar(40, 'Gerando imagem')
      progresso_no_meio = obter_job(banco, job.id)?.progresso
    })
    expect(parametros_vistos).toEqual({ ordem: 1 })
    expect(progresso_no_meio).toBe(40)
    expect(vistos.some((j) => j.progresso === 40 && j.etapa === 'Gerando imagem')).toBe(true)
    expect(vistos[0].status).toBe('executando')
    expect(vistos[0].progresso).toBe(0)
    expect(final?.status).toBe('concluido')
    expect(final?.progresso).toBe(100)
    expect(vistos.at(-1)?.status).toBe('concluido')
    expect(obter_job(banco, job.id)?.progresso).toBe(100)
  })

  it('ErroOperacional → erro com mensagem e sugestao', async () => {
    const job = criar_job(banco, { nome: 'render_imagem' })
    const final = await executar_como_job(ctx(), { job_id: job.id, signal: new AbortController().signal }, async () => {
      throw new ErroOperacional('ComfyUI fora do ar.', 'Ligue o ComfyUI.')
    })
    expect(final?.status).toBe('erro')
    expect(final?.mensagem).toBe('ComfyUI fora do ar.')
    expect(final?.sugestao).toBe('Ligue o ComfyUI.')

    const outro = criar_job(banco, { nome: 'render_imagem' })
    const final2 = await executar_como_job(ctx(), { job_id: outro.id, signal: new AbortController().signal }, async () => {
      throw new Error('boom')
    })
    expect(final2?.status).toBe('erro')
    expect(final2?.mensagem).toBe('boom')
    expect(final2?.sugestao).toBe('Erro inesperado. Tente novamente.')
  })

  it('abort → interrompido', async () => {
    const job = criar_job(banco, { nome: 'render_imagem' })
    const ctl = new AbortController()
    const final = await executar_como_job(ctx(), { job_id: job.id, signal: ctl.signal }, async (apoio) => {
      ctl.abort()
      if (apoio.signal.aborted) throw new Error('abortado')
    })
    expect(final?.status).toBe('interrompido')
    expect(obter_job(banco, job.id)?.status).toBe('interrompido')
  })

  it('reportar repetido com o mesmo inteiro não reemite', async () => {
    const job = criar_job(banco, { nome: 'render_imagem' })
    vistos.length = 0
    await executar_como_job(ctx(), { job_id: job.id, signal: new AbortController().signal }, async (apoio) => {
      apoio.reportar(10.2, 'Etapa')
      apoio.reportar(10.4, 'Etapa')
      apoio.reportar(9.6)
      apoio.reportar(150)
    })
    const progresso = vistos.filter((j) => j.status === 'executando').map((j) => j.progresso)
    // 0 (início), 10 (uma só vez), 99 (limite).
    expect(progresso).toEqual([0, 10, 99])
  })

  it('job sem projeto é gravado e aparece na fila', () => {
    const job = criar_job(banco, { nome: 'tarefa_de_sistema' })
    expect(job.projeto_id ?? null).toBeNull()
    expect(listar_jobs(banco).some((j) => j.id === job.id)).toBe(true)
  })

  it('estado final não sobrescreve job já interrompido', async () => {
    const job = criar_job(banco, { nome: 'render_imagem' })
    const final = await executar_como_job(ctx(), { job_id: job.id, signal: new AbortController().signal }, async () => {
      ao_fechar_aplicacao(banco, Date.now())
    })
    expect(final?.status).toBe('interrompido')
    expect(obter_job(banco, job.id)?.status).toBe('interrompido')
  })
})
