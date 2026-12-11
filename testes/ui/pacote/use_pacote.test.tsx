// pacote-publicacao · 6.1 · Hook do pacote: carrega, recarrega ao fim dos jobs do episódio e expõe as ações.
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RespostaPacote } from '@compartilhado/contratos/pacote'

const api = vi.hoisted(() => ({
  ler_pacote: vi.fn(), salvar_pacote: vi.fn(), gerar_pacote: vi.fn(), aprovar_pacote: vi.fn(), pedir_capa: vi.fn(), pedir_descricao: vi.fn(),
  listar_jobs: vi.fn(), retomar_job: vi.fn(), cancelar_job: vi.fn(), descartar_job: vi.fn(), limpar_jobs_concluidos: vi.fn(), historico_jobs: vi.fn(),
}))
vi.mock('@/api_pacote', () => api)
vi.mock('@/api', () => api)

import { use_pacote } from '@/componentes/episodio/pacote/use_pacote'
import { reiniciar_fila, useFilaStore, type JobFila } from '@/stores/fila'

const sem: RespostaPacote = { estado: 'sem', pacote: null, capa: { existe: false, desatualizada: false }, pasta: null, roteiro_desatualizado: false, exemplos: { titulos: [], ganchos: [] } }
const job = (extra: Partial<JobFila> = {}): JobFila => ({
  id: 'j1', nome: 'gerar_pacote', gpu: null, prioridade: 'interativo', status: 'executando', mensagem: null, sugestao: null,
  referencia: 'pacote:p1:ep_1', ...extra,
})

beforeEach(() => {
  reiniciar_fila()
  vi.clearAllMocks()
  api.ler_pacote.mockResolvedValue(sem)
})

describe('use_pacote', () => {
  it('carrega o pacote do episódio', async () => {
    const { result } = renderHook(() => use_pacote('p1', 1))
    await waitFor(() => expect(result.current.dados).toEqual(sem))
    expect(api.ler_pacote).toHaveBeenCalledWith('p1', 1)
  })

  it('recarrega quando o job de pacote do episódio termina, e só dele', async () => {
    const { result } = renderHook(() => use_pacote('p1', 1))
    await waitFor(() => expect(result.current.dados).not.toBeNull())
    act(() => { useFilaStore.getState().aplicar(job()) })
    await waitFor(() => expect(result.current.job_pacote?.status).toBe('executando'))
    expect(api.ler_pacote).toHaveBeenCalledTimes(1)
    act(() => { useFilaStore.getState().aplicar(job({ id: 'outro', referencia: 'pacote:p1:ep_2', status: 'concluido' })) })
    expect(api.ler_pacote).toHaveBeenCalledTimes(1)
    act(() => { useFilaStore.getState().aplicar(job({ status: 'concluido' })) })
    await waitFor(() => expect(api.ler_pacote).toHaveBeenCalledTimes(2))
  })

  it('recarrega também ao fim do job de capa, mesmo com erro', async () => {
    const { result } = renderHook(() => use_pacote('p1', 1))
    await waitFor(() => expect(result.current.dados).not.toBeNull())
    const capa = job({ id: 'c1', nome: 'compor_capa', referencia: 'capa:p1:ep_1' })
    act(() => { useFilaStore.getState().aplicar(capa) })
    expect(result.current.job_capa?.id).toBe('c1')
    act(() => { useFilaStore.getState().aplicar({ ...capa, status: 'erro', mensagem: 'Falhou' }) })
    await waitFor(() => expect(api.ler_pacote).toHaveBeenCalledTimes(2))
  })

  it('com vários jobs da mesma referência, acompanha o mais recente (Atualizar texto depois de gerar a capa)', async () => {
    useFilaStore.getState().aplicar(job({ id: 'c1', nome: 'render_capa', referencia: 'capa:p1:ep_1', status: 'concluido', criado_em: 1 }))
    const { result } = renderHook(() => use_pacote('p1', 1))
    await waitFor(() => expect(result.current.dados).not.toBeNull())
    const novo = job({ id: 'c2', nome: 'compor_capa', referencia: 'capa:p1:ep_1', status: 'pendente', criado_em: 2 })
    act(() => { useFilaStore.getState().aplicar(novo) })
    expect(result.current.job_capa?.id).toBe('c2')
    act(() => { useFilaStore.getState().aplicar({ ...novo, status: 'concluido' }) })
    await waitFor(() => expect(api.ler_pacote).toHaveBeenCalledTimes(2))
  })

  it('não recarrega por job já concluído que estava na fila ao abrir', async () => {
    useFilaStore.getState().aplicar(job({ status: 'concluido' }))
    const { result } = renderHook(() => use_pacote('p1', 1))
    await waitFor(() => expect(result.current.dados).not.toBeNull())
    expect(api.ler_pacote).toHaveBeenCalledTimes(1)
  })

  it('gerar põe o job na fila; salvar e aprovar devolvem o pacote e avisam a tela', async () => {
    api.gerar_pacote.mockResolvedValue({ jobs: [{ id: 'j9', referencia: 'pacote:p1:ep_1' }] })
    api.salvar_pacote.mockResolvedValue({ ...sem, estado: 'rascunho' })
    api.aprovar_pacote.mockImplementation(async () => {
      api.ler_pacote.mockResolvedValue({ ...sem, estado: 'aprovado' })
      return { ...sem, estado: 'aprovado', jobs: [{ id: 'j8', referencia: 'enredo:p1:ep_1' }] }
    })
    const ao_mudar = vi.fn()
    const { result } = renderHook(() => use_pacote('p1', 1, ao_mudar))
    await waitFor(() => expect(result.current.dados).not.toBeNull())
    await act(async () => { await result.current.gerar('mais curto') })
    expect(api.gerar_pacote).toHaveBeenCalledWith('p1', 1, 'mais curto')
    expect(useFilaStore.getState().jobs.some((j) => j.id === 'j9')).toBe(true)
    await act(async () => { await result.current.salvar({ titulo: 'X' }) })
    expect(api.salvar_pacote).toHaveBeenCalledWith('p1', 1, { titulo: 'X' })
    expect(result.current.dados?.estado).toBe('rascunho')
    await act(async () => { await result.current.aprovar() })
    expect(result.current.dados?.estado).toBe('aprovado')
    expect(useFilaStore.getState().jobs.some((j) => j.id === 'j8')).toBe(true)
    expect(ao_mudar).toHaveBeenCalled()
  })

  it('capa e descrição enfileiram os jobs; falha vira erro em pt-BR', async () => {
    api.pedir_capa.mockResolvedValue({ jobs: [{ id: 'c2', referencia: 'capa:p1:ep_1' }] })
    api.pedir_descricao.mockRejectedValue(Object.assign(new Error('Sem cenas.'), { sugestao: 'Escreva o roteiro.' }))
    const { result } = renderHook(() => use_pacote('p1', 1))
    await waitFor(() => expect(result.current.dados).not.toBeNull())
    await act(async () => { await result.current.capa('imagem', true) })
    expect(api.pedir_capa).toHaveBeenCalledWith('p1', 1, 'imagem', true)
    expect(useFilaStore.getState().jobs.some((j) => j.id === 'c2')).toBe(true)
    await act(async () => { await result.current.descricao() })
    expect(result.current.erro).toEqual({ mensagem: 'Sem cenas.', sugestao: 'Escreva o roteiro.' })
  })
})
