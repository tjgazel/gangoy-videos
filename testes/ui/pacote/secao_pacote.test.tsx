// pacote-publicacao · 6.3 · Seção Pacote do episódio: sem pacote, progresso e erro, rascunho, aprovado recolhido,
// aviso de roteiro desatualizado e o bloqueio de "Gerar este episódio".
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Pacote, RespostaPacote } from '@compartilhado/contratos/pacote'

const api = vi.hoisted(() => ({
  ler_pacote: vi.fn(), salvar_pacote: vi.fn(), gerar_pacote: vi.fn(), aprovar_pacote: vi.fn(), pedir_capa: vi.fn(), pedir_descricao: vi.fn(),
  gerar_episodio: vi.fn(), gerar_pendente_episodio: vi.fn(),
  url_capa: vi.fn((p: string, n: number) => `http://x/api/midia/${p}/episodio_${n}/capa.jpg`),
  listar_jobs: vi.fn(), retomar_job: vi.fn(), cancelar_job: vi.fn(), descartar_job: vi.fn(), limpar_jobs_concluidos: vi.fn(), historico_jobs: vi.fn(),
}))
vi.mock('@/api_pacote', () => api)
vi.mock('@/api', () => api)

import { SecaoPacote } from '@/componentes/episodio/pacote/secao_pacote'
import { use_pacote } from '@/componentes/episodio/pacote/use_pacote'
import { CabecalhoSemCenas } from '@/componentes/episodio/tela/cabecalho_sem_cenas'
import { reiniciar_fila, useFilaStore, type JobFila } from '@/stores/fila'

const pacote = (extra: Partial<Pacote> = {}): Pacote => ({
  titulos: ['O rio que engoliu a cidade'], titulo: null, promessa: 'Você vai descobrir o que houve.', capa_conceito: 'Rio escuro',
  capa_texto: 'O RIO', capa_prompt: 'dark river', capa_variacao: 0, capa_assinatura: null, aprovado_em: null, assinatura_roteiro: null,
  descricao: '', tags: [], criado_em: 1, atualizado_em: 1, ...extra,
})
const resposta = (estado: RespostaPacote['estado'], p: Pacote | null, extra: Partial<RespostaPacote> = {}): RespostaPacote => ({
  estado, pacote: p, capa: { existe: false, desatualizada: false }, pasta: null, roteiro_desatualizado: false, exemplos: { titulos: [], ganchos: [] }, ...extra,
})
const job = (extra: Partial<JobFila> = {}): JobFila => ({
  id: 'j1', nome: 'gerar_pacote', gpu: null, prioridade: 'interativo', status: 'executando', mensagem: null, sugestao: null, referencia: 'pacote:p1:ep_1', ...extra,
})

function Tela({ tem_cenas = false }: { tem_cenas?: boolean }) {
  const p = use_pacote('p1', 1)
  return <SecaoPacote projeto_id="p1" numero={1} pacote={p} tem_cenas={tem_cenas} />
}

beforeEach(() => { reiniciar_fila(); vi.clearAllMocks() })

describe('SecaoPacote', () => {
  it('sem pacote: "Gerar pacote" com instrução opcional', async () => {
    const u = userEvent.setup()
    api.ler_pacote.mockResolvedValue(resposta('sem', null))
    api.gerar_pacote.mockResolvedValue({ jobs: [{ id: 'j1', referencia: 'pacote:p1:ep_1' }] })
    render(<Tela />)
    await u.type(await screen.findByLabelText('Instrução (opcional)'), 'mais curto')
    await u.click(screen.getByRole('button', { name: 'Gerar pacote' }))
    expect(api.gerar_pacote).toHaveBeenCalledWith('p1', 1, 'mais curto')
    expect(useFilaStore.getState().jobs.some((j) => j.id === 'j1')).toBe(true)
  })

  it('job em andamento mostra o progresso; com erro, a mensagem e "Gerar de novo"', async () => {
    api.ler_pacote.mockResolvedValue(resposta('sem', null))
    render(<Tela />)
    await screen.findByRole('button', { name: 'Gerar pacote' })
    act(() => { useFilaStore.getState().aplicar(job()) })
    expect(await screen.findByTestId('progresso-job')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gerar pacote' })).not.toBeInTheDocument()
    act(() => { useFilaStore.getState().aplicar(job({ status: 'erro', mensagem: 'O modelo não respondeu.' })) })
    expect(await screen.findByTestId('pacote-erro-job')).toHaveTextContent('O modelo não respondeu.')
    expect(screen.getByRole('button', { name: 'Gerar de novo' })).toBeInTheDocument()
  })

  it('rascunho mostra o formulário aberto', async () => {
    api.ler_pacote.mockResolvedValue(resposta('rascunho', pacote()))
    render(<Tela />)
    expect(await screen.findByTestId('rascunho-pacote')).toBeInTheDocument()
  })

  it('aprovado fica recolhido com título, promessa e miniatura; "Editar" abre; "Gerar de novo" confirma', async () => {
    const u = userEvent.setup()
    api.ler_pacote.mockResolvedValue(resposta('aprovado', pacote({ titulo: 'O rio que engoliu a cidade', aprovado_em: 5 }), { capa: { existe: true, desatualizada: false } }))
    api.gerar_pacote.mockResolvedValue({ jobs: [{ id: 'j2', referencia: 'pacote:p1:ep_1' }] })
    render(<Tela />)
    expect(await screen.findByTestId('pacote-resumo')).toHaveTextContent('O rio que engoliu a cidade')
    expect(screen.getByTestId('pacote-resumo')).toHaveTextContent('Você vai descobrir o que houve.')
    expect(screen.getByTestId('pacote-miniatura')).toHaveAttribute('src', expect.stringContaining('episodio_1/capa.jpg'))
    expect(screen.queryByTestId('rascunho-pacote')).not.toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Editar' }))
    expect(screen.getByTestId('rascunho-pacote')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Recolher' }))
    await u.click(screen.getByRole('button', { name: 'Gerar de novo' }))
    expect(api.gerar_pacote).not.toHaveBeenCalled()
    expect(screen.getByText(/a aprovação será desfeita/i)).toBeInTheDocument()
    await u.click(screen.getByTestId('confirmar-regerar-pacote'))
    await waitFor(() => expect(api.gerar_pacote).toHaveBeenCalledWith('p1', 1, undefined))
    expect(await screen.findByTestId('pacote-gerando')).toBeInTheDocument()
  })

  it('roteiro desatualizado mostra o aviso e "Gerar de novo este episódio"', async () => {
    const u = userEvent.setup()
    api.ler_pacote.mockResolvedValue(resposta('aprovado', pacote({ titulo: 'T', aprovado_em: 5 }), { roteiro_desatualizado: true }))
    api.gerar_episodio.mockResolvedValue({ jobs: [] })
    render(<Tela tem_cenas />)
    expect(await screen.findByText(/O roteiro foi escrito com outro título ou promessa/)).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Gerar de novo este episódio' }))
    await u.click(screen.getByTestId('confirmar-regerar-episodio-pacote'))
    await waitFor(() => expect(api.gerar_episodio).toHaveBeenCalledWith('p1', 1))
  })

  it('sem o aviso quando o roteiro está em dia', async () => {
    api.ler_pacote.mockResolvedValue(resposta('aprovado', pacote({ titulo: 'T', aprovado_em: 5 })))
    render(<Tela tem_cenas />)
    await screen.findByTestId('pacote-resumo')
    expect(screen.queryByText(/O roteiro foi escrito com outro título/)).not.toBeInTheDocument()
  })
})

describe('CabecalhoSemCenas com o pacote', () => {
  const episodio = { numero: 1, titulo: 'T', resumo: 'R', cenas: 0, duracao_s: 0, estado: 'pendente', momentos: [], concluido: false, memoria: null, final: { existe: false, desatualizado: false } } as never
  const base = { episodio, anterior_concluido: true, ocupado: false, on_gerar_cenas: vi.fn(), on_regerar: vi.fn() }

  it('"Gerar este episódio" fica desabilitado com "Aprove o pacote antes"', () => {
    render(<CabecalhoSemCenas {...base} pacote_aprovado={false} />)
    expect(screen.getByTestId('gerar-este-episodio')).toBeDisabled()
    expect(screen.getByTestId('ep-motivo-bloqueio')).toHaveTextContent('Aprove o pacote antes')
  })

  it('com o pacote aprovado, habilita; sem a prop, não bloqueia', () => {
    const { rerender } = render(<CabecalhoSemCenas {...base} pacote_aprovado />)
    expect(screen.getByTestId('gerar-este-episodio')).toBeEnabled()
    rerender(<CabecalhoSemCenas {...base} />)
    expect(screen.getByTestId('gerar-este-episodio')).toBeEnabled()
  })

  it('o motivo do pacote vem antes do "Conclua o episódio N antes"', () => {
    render(<CabecalhoSemCenas {...base} episodio={{ ...(episodio as object), numero: 2 } as never} anterior_concluido={false} pacote_aprovado={false} />)
    expect(screen.getByTestId('ep-motivo-bloqueio')).toHaveTextContent('Aprove o pacote antes')
  })
})
