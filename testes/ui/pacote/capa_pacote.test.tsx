// pacote-publicacao · 6.4 · Capa na seção Pacote: prévia, "Gerar capa", "Outra versão", "Atualizar texto", progresso e "Abrir pasta".
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Pacote, RespostaPacote } from '@compartilhado/contratos/pacote'

const api = vi.hoisted(() => ({
  ler_pacote: vi.fn(), salvar_pacote: vi.fn(), gerar_pacote: vi.fn(), aprovar_pacote: vi.fn(), pedir_capa: vi.fn(), pedir_descricao: vi.fn(),
  url_capa: vi.fn((p: string, n: number, v?: unknown) => `http://x/api/midia/${p}/episodio_${n}/capa.jpg?v=${String(v)}`),
  gerar_episodio: vi.fn(), gerar_pendente_episodio: vi.fn(),
  listar_jobs: vi.fn(), retomar_job: vi.fn(), cancelar_job: vi.fn(), descartar_job: vi.fn(), limpar_jobs_concluidos: vi.fn(), historico_jobs: vi.fn(),
}))
vi.mock('@/api_pacote', () => api)
vi.mock('@/api', () => api)

import { CapaPacote } from '@/componentes/episodio/pacote/capa_pacote'
import { use_pacote } from '@/componentes/episodio/pacote/use_pacote'
import { reiniciar_fila, useFilaStore, type JobFila } from '@/stores/fila'

const pacote = (extra: Partial<Pacote> = {}): Pacote => ({
  titulos: ['O rio que engoliu a cidade'], titulo: 'O rio', promessa: 'p', capa_conceito: 'Rio escuro',
  capa_texto: 'O RIO', capa_prompt: 'dark river', capa_variacao: 2, capa_assinatura: 'abc', aprovado_em: 1, assinatura_roteiro: null,
  descricao: '', tags: [], criado_em: 1, atualizado_em: 1, ...extra,
})
const resposta = (p: Pacote, capa = { existe: true, desatualizada: false }): RespostaPacote => ({
  estado: 'aprovado', pacote: p, capa, pasta: null, roteiro_desatualizado: false, exemplos: { titulos: [], ganchos: [] },
})
const job = (extra: Partial<JobFila> = {}): JobFila => ({
  id: 'c1', nome: 'render_capa', gpu: null, prioridade: 'interativo', status: 'executando', mensagem: null, sugestao: null, referencia: 'capa:p1:ep_1', ...extra,
})

function Tela() {
  const p = use_pacote('p1', 1)
  return p.dados ? <CapaPacote projeto_id="p1" numero={1} pacote={p} /> : null
}

beforeEach(() => { reiniciar_fila(); vi.clearAllMocks() })
afterEach(() => { delete (window as { gangoy?: unknown }).gangoy })

describe('CapaPacote', () => {
  it('sem capa: espaço vazio e "Gerar capa" pede o modo imagem e põe o job na fila', async () => {
    const u = userEvent.setup()
    api.ler_pacote.mockResolvedValue(resposta(pacote(), { existe: false, desatualizada: false }))
    api.pedir_capa.mockResolvedValue({ jobs: [{ id: 'c1', referencia: 'capa:p1:ep_1' }] })
    render(<Tela />)
    await u.click(await screen.findByRole('button', { name: 'Gerar capa' }))
    expect(api.pedir_capa).toHaveBeenCalledWith('p1', 1, 'imagem', false)
    expect(useFilaStore.getState().jobs.some((j) => j.id === 'c1')).toBe(true)
    expect(screen.queryByTestId('capa-previa')).not.toBeInTheDocument()
  })

  it('com capa: mostra a prévia com a versão e "Outra versão" pede imagem nova', async () => {
    const u = userEvent.setup()
    api.ler_pacote.mockResolvedValue(resposta(pacote()))
    api.pedir_capa.mockResolvedValue({ jobs: [] })
    render(<Tela />)
    const img = await screen.findByTestId('capa-previa')
    expect(img).toHaveAttribute('src', expect.stringContaining('capa.jpg?v=2-abc'))
    expect(screen.queryByRole('button', { name: 'Atualizar texto' })).not.toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Outra versão' }))
    expect(api.pedir_capa).toHaveBeenCalledWith('p1', 1, 'imagem', true)
  })

  it('"Atualizar texto" só com a capa desatualizada e pede o modo texto', async () => {
    const u = userEvent.setup()
    api.ler_pacote.mockResolvedValue(resposta(pacote(), { existe: true, desatualizada: true }))
    api.pedir_capa.mockResolvedValue({ jobs: [] })
    render(<Tela />)
    await u.click(await screen.findByRole('button', { name: 'Atualizar texto' }))
    expect(api.pedir_capa).toHaveBeenCalledWith('p1', 1, 'texto', false)
  })

  it('job em andamento: progresso no lugar da prévia e botões desabilitados', async () => {
    api.ler_pacote.mockResolvedValue(resposta(pacote()))
    render(<Tela />)
    await screen.findByTestId('capa-previa')
    act(() => { useFilaStore.getState().aplicar(job()) })
    expect(await screen.findByTestId('progresso-job')).toBeInTheDocument()
    expect(screen.queryByTestId('capa-previa')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Outra versão' })).toBeDisabled()
  })

  it('sem prompt ou sem texto: "Gerar capa" desabilitado com o motivo', async () => {
    api.ler_pacote.mockResolvedValue(resposta(pacote({ capa_prompt: ' ' }), { existe: false, desatualizada: false }))
    render(<Tela />)
    expect(await screen.findByRole('button', { name: 'Gerar capa' })).toBeDisabled()
    expect(screen.getByText('Falta o prompt da capa.')).toBeInTheDocument()
  })

  it('"Abrir pasta" só no Electron e abre a pasta do episódio', async () => {
    const u = userEvent.setup()
    api.ler_pacote.mockResolvedValue(resposta(pacote()))
    const { unmount } = render(<Tela />)
    await screen.findByTestId('capa-previa')
    expect(screen.queryByRole('button', { name: 'Abrir pasta' })).not.toBeInTheDocument()
    unmount()
    const abrir = vi.fn().mockResolvedValue({ ok: true })
    ;(window as unknown as { gangoy: unknown }).gangoy = { abrir_pasta: abrir }
    api.ler_pacote.mockResolvedValue({ ...resposta(pacote()), pasta: 'C:\\p\\projetos\\x\\episodio_1' })
    render(<Tela />)
    await u.click(await screen.findByRole('button', { name: 'Abrir pasta' }))
    expect(abrir).toHaveBeenCalledWith('C:\\p\\projetos\\x\\episodio_1')
  })
})
