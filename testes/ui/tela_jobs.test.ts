// fila-e-historico-jobs · tarefa 2.3 · Tela Jobs: histórico paginado, filtro, ações e recarga.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { espioes, montar, corpo_documento } from './montar'

const api = vi.hoisted(() => ({
  historico_jobs: vi.fn(),
  listar_projetos: vi.fn(),
  cancelar_job: vi.fn(),
  retomar_job: vi.fn(),
  descartar_job: vi.fn(),
  limpar_jobs_concluidos: vi.fn(),
}))

const rota = vi.hoisted(() => ({ query: {} as Record<string, string> }))

// A tela só lê `route.query.status`; o router em memória do helper não tem rota /jobs.
vi.mock('vue-router', async (original) => {
  const { reactive } = await import('vue')
  return {
    ...(await original<typeof import('vue-router')>()),
    // Reativo, para a tela poder observar a troca da query com ela já aberta.
    useRoute: () => reactive(rota),
  }
})

vi.mock('../../frontend/src/api', () => {
  class ErroApi extends Error {}
  return { ErroApi, ...api }
})

import Jobs from '../../frontend/src/telas/jobs.vue'
import { useFilaStore } from '../../frontend/src/stores/fila'
import type { VueWrapper } from '@vue/test-utils'

const T0 = new Date(2026, 0, 5, 14, 30, 0).getTime()

function job(id: string, status: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    nome: 'render_imagem',
    gpu: '0',
    prioridade: 'batch',
    status,
    mensagem: null,
    sugestao: null,
    referencia: null,
    projeto_id: 'p1',
    criado_em: T0,
    finalizado_em: null,
    ...extra,
  }
}

const todos = [
  job('j-pend', 'pendente'),
  job('j-exec', 'executando'),
  job('j-ok', 'concluido', { finalizado_em: T0 + 125_000 }),
  job('j-erro', 'erro', { mensagem: 'Falhou ao gerar', sugestao: 'Tente outra GPU' }),
]

function resposta(jobs: unknown[], total = jobs.length, pagina = 1) {
  return { jobs, total, pagina, por_pagina: 50 }
}

async function montar_tela() {
  const w = montar(Jobs)
  await flushPromises()
  return w
}

function html_da(w: VueWrapper) {
  return w.html()
}

beforeEach(() => {
  rota.query = {}
  for (const f of Object.values(api)) f.mockReset()
  api.listar_projetos.mockResolvedValue([{ id: 'p1', titulo: 'Meu Projeto' }])
  api.historico_jobs.mockImplementation(async (_p: number, status?: string) =>
    resposta(status ? todos.filter((j) => j.status === status) : todos),
  )
  api.limpar_jobs_concluidos.mockResolvedValue({ removidos: 1 })
})

afterEach(() => {
  vi.useRealTimers()
  espioes?.erro.mockRestore()
  espioes?.aviso.mockRestore()
})

describe('tela jobs', () => {
  it('lista e filtro: só os com erro, com mensagem e sugestão', async () => {
    const w = await montar_tela()
    expect(api.historico_jobs).toHaveBeenCalledWith(1, undefined)
    expect(html_da(w)).toContain('j-ok')
    await w.find('[data-testid="filtro-erro"]').trigger('click')
    await flushPromises()
    expect(api.historico_jobs).toHaveBeenLastCalledWith(1, 'erro')
    const linhas = w.findAll('[data-testid^="linha-"]')
    expect(linhas).toHaveLength(1)
    expect(linhas[0].text()).toContain('Falhou ao gerar')
    expect(linhas[0].text()).toContain('Tente outra GPU')
    w.unmount()
  })

  it('troca de página: pede a página 2 com o filtro atual e mostra 3 páginas', async () => {
    api.historico_jobs.mockImplementation(async (p: number) => resposta(todos, 120, p))
    const w = await montar_tela()
    await w.find('[data-testid="filtro-erro"]').trigger('click')
    await flushPromises()
    const itens = () => w.findAll('[data-testid="paginacao"] .v-pagination__item')
    expect(itens()).toHaveLength(3)
    await itens()[1].find('button').trigger('click')
    await flushPromises()
    expect(api.historico_jobs).toHaveBeenLastCalledWith(2, 'erro')
    w.unmount()
  })

  it('ações por estado', async () => {
    const w = await montar_tela()
    const texto = (id: string) => w.find(`[data-testid="linha-${id}"]`)
    expect(texto('j-pend').find('[data-testid="acao-cancelar"]').exists()).toBe(true)
    expect(texto('j-exec').find('[data-testid="acao-cancelar"]').exists()).toBe(true)
    expect(texto('j-erro').find('[data-testid="acao-tentar"]').text()).toContain('Tentar de novo')
    expect(texto('j-erro').find('[data-testid="acao-descartar"]').exists()).toBe(true)
    expect(texto('j-ok').find('[data-testid="acao-descartar"]').exists()).toBe(true)
    expect(texto('j-ok').find('[data-testid="acao-cancelar"]').exists()).toBe(false)
    expect(texto('j-pend').find('[data-testid="acao-descartar"]').exists()).toBe(false)
    w.unmount()
  })

  it('projeto inexistente vira "—", existente mostra o título; término com duração', async () => {
    api.historico_jobs.mockResolvedValue(
      resposta([job('j-ok', 'concluido', { finalizado_em: T0 + 125_000 }), job('j-x', 'pendente', { projeto_id: 'sumiu' })]),
    )
    const w = await montar_tela()
    const ok = w.find('[data-testid="linha-j-ok"]').text()
    expect(ok).toContain('Meu Projeto')
    expect(ok).toContain('terminou 14:32 · 2 min 5 s')
    const x = w.find('[data-testid="linha-j-x"]').text()
    expect(x).toContain('—')
    expect(x).not.toContain('terminou')
    w.unmount()
  })

  it('job anterior à migration (término = criação) mostra só a hora, sem "0 s"', async () => {
    api.historico_jobs.mockResolvedValue(resposta([job('j-velho', 'concluido', { finalizado_em: T0 })]))
    const w = await montar_tela()
    const velho = w.find('[data-testid="linha-j-velho"]').text()
    expect(velho).toContain('terminou')
    expect(velho).not.toContain('·')
    w.unmount()
  })

  it('filtro inicial lido de ?status=erro', async () => {
    rota.query = { status: 'erro' }
    const w = await montar_tela()
    expect(api.historico_jobs).toHaveBeenCalledWith(1, 'erro')
    expect(api.historico_jobs).not.toHaveBeenCalledWith(1, undefined)
    expect(w.findAll('[data-testid^="linha-"]')).toHaveLength(1)
    w.unmount()
  })

  it('filtro segue a query quando a tela já está aberta (alerta do dock)', async () => {
    const w = await montar_tela()
    api.historico_jobs.mockClear()
    const { reactive } = await import('vue')
    reactive(rota).query = { status: 'erro' }
    await flushPromises()
    expect(api.historico_jobs).toHaveBeenCalledWith(1, 'erro')
    w.unmount()
  })

  it('recarrega a página atual (debounce de 500 ms) quando um job muda ou é removido', async () => {
    const w = await montar_tela()
    const fila = useFilaStore()
    vi.useFakeTimers()
    api.historico_jobs.mockClear()
    fila.aplicar(job('j-pend', 'executando') as never)
    await vi.advanceTimersByTimeAsync(100)
    expect(api.historico_jobs).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(500)
    expect(api.historico_jobs).toHaveBeenCalledTimes(1)
    fila.jobs = fila.jobs.slice(1)
    await vi.advanceTimersByTimeAsync(600)
    expect(api.historico_jobs).toHaveBeenCalledTimes(2)
    w.unmount()
  })

  it('limpar concluídos pede confirmação e só então chama a API', async () => {
    const w = await montar_tela()
    await w.find('[data-testid="limpar-concluidos"]').trigger('click')
    await flushPromises()
    expect(api.limpar_jobs_concluidos).not.toHaveBeenCalled()
    const botao = corpo_documento().querySelector('[data-testid="confirmar-limpeza"]')
    expect(botao).not.toBeNull()
    botao!.click()
    await flushPromises()
    expect(api.limpar_jobs_concluidos).toHaveBeenCalledTimes(1)
    w.unmount()
  })

  describe('seleção e ações em lote', () => {
    const marcar = async (w: VueWrapper, id: string) => {
      await w.find(`[data-testid="selecionar-${id}"] input`).setValue(true)
      await flushPromises()
    }
    const barra = (w: VueWrapper) => w.find('[data-testid="barra-lote"]')
    const tres_erros = () => [
      job('e10', 'erro', { criado_em: T0 + 10 * 3_600_000 }),
      job('e9', 'erro', { criado_em: T0 + 9 * 3_600_000 }),
      job('e11', 'erro', { criado_em: T0 + 11 * 3_600_000 }),
    ]

    beforeEach(() => {
      api.retomar_job.mockResolvedValue(undefined)
      api.descartar_job.mockResolvedValue(undefined)
    })

    it('selecionar todos + Descartar (3): só os finalizados, depois limpa a seleção', async () => {
      api.historico_jobs.mockResolvedValue(
        resposta([job('e1', 'erro'), job('e2', 'erro'), job('c1', 'concluido'), job('p1', 'pendente')]),
      )
      const w = await montar_tela()
      expect(barra(w).exists()).toBe(false)
      await w.find('[data-testid="selecionar-todos"] input').setValue(true)
      await flushPromises()
      expect(barra(w).text()).toContain('4 selecionados')
      expect(w.find('[data-testid="lote-descartar"]').text()).toContain('Descartar (3)')
      await w.find('[data-testid="lote-descartar"]').trigger('click')
      await flushPromises()
      const ids = api.descartar_job.mock.calls.map((c) => c[0]).sort()
      expect(ids).toEqual(['c1', 'e1', 'e2'])
      expect(api.descartar_job).not.toHaveBeenCalledWith('p1')
      expect(barra(w).exists()).toBe(false)
      w.unmount()
    })

    it('Tentar de novo retoma por criado_em crescente', async () => {
      api.historico_jobs.mockResolvedValue(resposta(tres_erros()))
      const w = await montar_tela()
      for (const id of ['e10', 'e9', 'e11']) await marcar(w, id)
      expect(w.find('[data-testid="lote-tentar"]').text()).toContain('Tentar de novo (3)')
      await w.find('[data-testid="lote-tentar"]').trigger('click')
      await flushPromises()
      expect(api.retomar_job.mock.calls.map((c) => c[0])).toEqual(['e9', 'e10', 'e11'])
      w.unmount()
    })

    it('trocar de filtro limpa a seleção', async () => {
      const w = await montar_tela()
      await marcar(w, 'j-ok')
      await marcar(w, 'j-erro')
      expect(barra(w).text()).toContain('2 selecionados')
      await w.find('[data-testid="filtro-erro"]').trigger('click')
      await flushPromises()
      expect(barra(w).exists()).toBe(false)
      w.unmount()
    })

    it('falha no meio do lote não interrompe as demais e é informada', async () => {
      api.historico_jobs.mockResolvedValue(resposta(tres_erros()))
      api.descartar_job.mockImplementation(async (id: string) => {
        if (id === 'e10') throw new Error('boom')
      })
      const w = await montar_tela()
      await w.find('[data-testid="selecionar-todos"] input').setValue(true)
      await flushPromises()
      await w.find('[data-testid="lote-descartar"]').trigger('click')
      await flushPromises()
      expect(api.descartar_job).toHaveBeenCalledTimes(3)
      expect(w.find('[data-testid="erro-jobs"]').text()).toBe('1 de 3 ações falharam.')
      expect(barra(w).exists()).toBe(false)
      w.unmount()
    })
  })
})
