// F0 · T-9 · Fila de jobs + agendador por GPU (C-6, C-7, C-8, C-10):
//  - agendador_serializa_mesma_gpu: dois jobs na mesma GPU executam em série (C-6)
//  - agendador_paralelo_gps_diferentes: jobs em GPUs distintas executam em paralelo (C-6)
//  - prioridade_interativo_antes_batch: interativo entra após um batch, antes executa (C-7)
//  - fila_ordenar_pendentes: pendentes no banco já saem interativo antes de batch (C-7)
//  - job_falha_com_mensagem_e_sugestao: registro estruturado + a API devolve (C-8)
//  - job_interrompido_pede_retomar: ativo ao fechar → interrompido; retomar → pendente (C-10)
//  - retomar_job_em_outro_estado: 409 (a opção só vale para interrompidos) (C-10)
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { agendar, type EventoAgendamento, type JobAgendamento } from '../../../backend/fila/agendador_gpu'
import {
  ao_fechar_aplicacao,
  criar_job,
  falhar_job,
  marcar_executando,
  prontos_para_agendar,
} from '../../../backend/fila/fila_jobs'

let dir_app: string
let inst: InstanciaServidor | null = null
let base: string

beforeAll(async () => {
  // Banco do app em diretório temporário: o teste não pode poluir o workspace real.
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-jobs-'))
  const instancia = criar_servidor(path.join(dir_app, 'gangoy.sqlite'), 0)
  await instancia.iniciar()
  inst = instancia
  base = `http://127.0.0.1:${instancia.porta}`
})

afterAll(() => {
  void inst?.parar()
  try {
    rmSync(dir_app, { recursive: true, force: true })
  } catch {
    /* diretório temporário; pode já ter sido removido */
  }
})

function esperar(ms: number): Promise<void> {
  return new Promise((resolver) => setTimeout(resolver, ms))
}

function indice(eventos: EventoAgendamento[], evento: 'inicio' | 'fim', id: string): number {
  return eventos.findIndex((e) => e.evento === evento && e.id === id)
}

function mock_job(id: string, gpu: string, prioridade: 'interativo' | 'batch', duracao_ms: number): JobAgendamento {
  return {
    id,
    gpu,
    prioridade,
    executar: async () => {
      await esperar(duracao_ms)
    },
  }
}

describe('F0 T-9 — agendador por GPU (C-6, C-7)', () => {
  it('agendador_serializa_mesma_gpu: dois jobs em gpu0 — o segundo só inicia após o primeiro terminar', async () => {
    const { eventos } = await agendar([
      mock_job('a', 'gpu0', 'batch', 40),
      mock_job('b', 'gpu0', 'batch', 20),
    ])
    expect(indice(eventos, 'inicio', 'b')).toBeGreaterThan(indice(eventos, 'fim', 'a'))
  })

  it('agendador_paralelo_gps_diferentes: gpu0 e gpu1 — o segundo inicia enquanto o primeiro está rodando', async () => {
    const { eventos } = await agendar([
      mock_job('a', 'gpu0', 'batch', 40),
      mock_job('b', 'gpu1', 'batch', 40),
    ])
    expect(indice(eventos, 'inicio', 'b')).toBeLessThan(indice(eventos, 'fim', 'a'))
  })

  it('prioridade_interativo_antes_batch: interativo enfileirado após um batch inicia antes dele', async () => {
    const { eventos } = await agendar([
      mock_job('batch', 'gpu0', 'batch', 40),
      mock_job('interativo', 'gpu0', 'interativo', 20),
    ])
    expect(indice(eventos, 'inicio', 'interativo')).toBeLessThan(indice(eventos, 'inicio', 'batch'))
  })
})

describe('F0 T-9 — fila de jobs no banco (C-7, C-8, C-10)', () => {
  it('fila_ordenar_pendentes: prontos_para_agendar devolve interativos antes dos batches', () => {
    const banco = inst?.banco
    expect(banco).toBeDefined()
    const batch = criar_job(banco!, { nome: 'lote da noite', gpu: 'gpu0', prioridade: 'batch' })
    const interativo = criar_job(banco!, { nome: 'preview', gpu: 'gpu0', prioridade: 'interativo' })
    const ids = prontos_para_agendar(banco!).map((j) => j.id)
    expect(ids.indexOf(interativo.id)).toBeLessThan(ids.indexOf(batch.id))
  })

  it('job_falha_com_mensagem_e_sugestao: registro estruturado (mensagem + sugestao) e a API devolve', async () => {
    const banco = inst?.banco
    expect(banco).toBeDefined()
    const job = criar_job(banco!, { nome: 'render', gpu: 'gpu0', prioridade: 'batch' })
    falhar_job(banco!, job.id, 'VRAM insuficiente para o modelo.', 'Reduza a resolução ou escolha um modelo menor.', Date.now())

    const res = await fetch(`${base}/api/jobs`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as {
      jobs: Array<{ id: string; status: string; mensagem: string | null; sugestao: string | null }>
    }
    const achado = corpo.jobs.find((j) => j.id === job.id)
    expect(achado?.status).toBe('erro')
    expect(achado?.mensagem).toBe('VRAM insuficiente para o modelo.')
    expect(achado?.sugestao).toBe('Reduza a resolução ou escolha um modelo menor.')
  })

  it('job_interrompido_pede_retomar: ativo ao fechar vira interrompido; retomar pela API volta para pendente', async () => {
    const banco = inst?.banco
    expect(banco).toBeDefined()
    const job = criar_job(banco!, { nome: 'montagem', gpu: 'gpu1', prioridade: 'interativo' })
    marcar_executando(banco!, job.id)

    // "O app fechou": o job ativo passa a interrompido.
    expect(ao_fechar_aplicacao(banco!, Date.now())).toBeGreaterThanOrEqual(1)

    const corpo = (await (await fetch(`${base}/api/jobs`)).json()) as {
      jobs: Array<{ id: string; status: string }>
    }
    expect(corpo.jobs.find((j) => j.id === job.id)?.status).toBe('interrompido')

    const retomar = await fetch(`${base}/api/jobs/${job.id}/retomar`, { method: 'POST' })
    expect(retomar.status).toBe(200)
    const resposta = (await retomar.json()) as { job: { status: string } }
    expect(resposta.job.status).toBe('pendente')
  })

  it('retomar_job_em_outro_estado: 409 — a opção de retomar só vale para interrompidos', async () => {
    const banco = inst?.banco
    expect(banco).toBeDefined()
    const job = criar_job(banco!, { nome: 'pendente comum', prioridade: 'batch' })
    const res = await fetch(`${base}/api/jobs/${job.id}/retomar`, { method: 'POST' })
    expect(res.status).toBe(409)
  })
})
