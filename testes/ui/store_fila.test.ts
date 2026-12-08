// executor-jobs · 4.2 · stores/fila.ts como única conexão SSE, com estado da conexão.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { EventSourceFalso } from '../apoio/event_source_falso'

const api = vi.hoisted(() => ({
  listar_jobs: vi.fn(),
  retomar_job: vi.fn(),
  cancelar_job: vi.fn(),
  descartar_job: vi.fn(),
  limpar_jobs_concluidos: vi.fn(),
  historico_jobs: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)

import { useFilaStore } from '../../frontend/src/stores/fila'

const job = (extra: Record<string, unknown> = {}) => ({
  id: 'j1',
  nome: 'video',
  gpu: null,
  prioridade: 'batch',
  status: 'executando',
  mensagem: null,
  sugestao: null,
  referencia: 'video:p1:cena_1',
  progresso: 0,
  etapa: null,
  ...extra,
})

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
  EventSourceFalso.reiniciar()
  vi.stubGlobal('EventSource', EventSourceFalso)
  api.listar_jobs.mockResolvedValue([])
})

describe('store fila · conexão única', () => {
  it('estado_conexao: conectando, aberta e caiu no erro', () => {
    const fila = useFilaStore()
    fila.conectar()
    const fonte = EventSourceFalso.instancias[0]
    expect(fila.estado_conexao).toBe('conectando')
    fonte.abrir()
    expect(fila.estado_conexao).toBe('aberta')
    fonte.falhar()
    expect(fila.estado_conexao).toBe('caiu')
  })

  it('conectar é idempotente: uma só EventSource', () => {
    const fila = useFilaStore()
    fila.conectar()
    fila.conectar()
    expect(EventSourceFalso.instancias).toHaveLength(1)
  })

  it('job_atualizado aplica progresso e etapa', () => {
    const fila = useFilaStore()
    fila.conectar()
    const fonte = EventSourceFalso.instancias[0]
    fonte.emitir('job_atualizado', { job: job({ progresso: 10, etapa: 'preparando' }) })
    fonte.emitir('job_atualizado', { job: job({ progresso: 55, etapa: 'gerando' }) })
    expect(fila.jobs).toHaveLength(1)
    expect(fila.jobs[0].progresso).toBe(55)
    expect(fila.jobs[0].etapa).toBe('gerando')
  })

  it('ao reabrir depois de queda recarrega listar_jobs', async () => {
    const fila = useFilaStore()
    fila.conectar()
    const fonte = EventSourceFalso.instancias[0]
    fonte.abrir()
    expect(api.listar_jobs).not.toHaveBeenCalled()
    api.listar_jobs.mockResolvedValue([job({ progresso: 80 })])
    fonte.falhar()
    fonte.abrir()
    await vi.waitFor(() => expect(fila.jobs[0]?.progresso).toBe(80))
    expect(api.listar_jobs).toHaveBeenCalledTimes(1)
  })

  it("ouvir('ferramenta_progresso', fn) recebe o quadro e desinscreve", () => {
    const fila = useFilaStore()
    fila.conectar()
    const fonte = EventSourceFalso.instancias[0]
    const fn = vi.fn()
    const desinscrever = fila.ouvir('ferramenta_progresso', fn)
    fonte.emitir('ferramenta_progresso', { nome: 'comfyui', fase: 'baixando', bytes: 1, total: 2 })
    expect(fn).toHaveBeenCalledWith({ nome: 'comfyui', fase: 'baixando', bytes: 1, total: 2 })
    desinscrever()
    fonte.emitir('ferramenta_progresso', { nome: 'comfyui', fase: 'pip' })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('ouvir antes de conectar liga o tipo quando a fonte abre', () => {
    const fila = useFilaStore()
    const fn = vi.fn()
    fila.ouvir('ferramenta_progresso', fn)
    fila.conectar()
    EventSourceFalso.instancias[0].emitir('ferramenta_progresso', { nome: 'x', fase: 'pip' })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('cancelar(id) chama cancelar_job e aplica o job devolvido', async () => {
    api.cancelar_job.mockResolvedValue(job({ status: 'interrompido', cancelado_em: 5 }))
    const fila = useFilaStore()
    await fila.cancelar('j1')
    expect(api.cancelar_job).toHaveBeenCalledWith('j1')
    expect(fila.jobs[0].status).toBe('interrompido')
  })

  it('jobs_removidos tira os ids da lista e mantém os demais', () => {
    const fila = useFilaStore()
    fila.conectar()
    const fonte = EventSourceFalso.instancias[0]
    fonte.emitir('job_atualizado', { job: job({ id: 'j1' }) })
    fonte.emitir('job_atualizado', { job: job({ id: 'j2' }) })
    fonte.emitir('jobs_removidos', { ids: ['j1'] })
    expect(fila.jobs.map((j) => j.id)).toEqual(['j2'])
  })

  it('descartar(id) chama descartar_job', async () => {
    api.descartar_job.mockResolvedValue(undefined)
    const fila = useFilaStore()
    await fila.descartar('j1')
    expect(api.descartar_job).toHaveBeenCalledWith('j1')
  })

  it('limpar_concluidos() chama limpar_jobs_concluidos', async () => {
    api.limpar_jobs_concluidos.mockResolvedValue({ removidos: 2 })
    const fila = useFilaStore()
    await fila.limpar_concluidos()
    expect(api.limpar_jobs_concluidos).toHaveBeenCalledTimes(1)
  })

  it('com_erro conta só os jobs em erro', () => {
    const fila = useFilaStore()
    fila.conectar()
    const fonte = EventSourceFalso.instancias[0]
    fonte.emitir('job_atualizado', { job: job({ id: 'a', status: 'erro' }) })
    fonte.emitir('job_atualizado', { job: job({ id: 'b', status: 'concluido' }) })
    fonte.emitir('job_atualizado', { job: job({ id: 'c', status: 'erro' }) })
    expect(fila.com_erro.map((j) => j.id)).toEqual(['a', 'c'])
  })

  it('historico_jobs monta a query com pagina e status (ou só pagina)', async () => {
    const real = await vi.importActual<typeof import('../../frontend/src/api')>('../../frontend/src/api')
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      statusText: '',
      json: async () => ({ jobs: [], total: 0, pagina: 1, por_pagina: 50 }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    const url = (i: number) => String((fetchMock.mock.calls[i] as unknown as [string])[0])
    await real.historico_jobs(2, 'erro')
    expect(url(0)).toMatch(/\/api\/jobs\/historico\?pagina=2&status=erro$/)
    await real.historico_jobs(1)
    expect(url(1)).toMatch(/\/api\/jobs\/historico\?pagina=1$/)
    vi.unstubAllGlobals()
  })
})

describe('store fila · job enfileirado pelo POST', () => {
  it('job sem status (resposta 202) entra como pendente', () => {
    const fila = useFilaStore()
    fila.aplicar({ id: 'j1', referencia: 'traducao:p1:cena:1:visual' } as never)
    expect(fila.jobs.find((j) => j.id === 'j1')?.status).toBe('pendente')
  })
})
