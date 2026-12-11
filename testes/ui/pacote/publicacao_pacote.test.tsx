// pacote-publicacao · 6.5 · Descrição e tags na seção Pacote.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Pacote, RespostaPacote } from '@compartilhado/contratos/pacote'

const api = vi.hoisted(() => ({
  ler_pacote: vi.fn(), salvar_pacote: vi.fn(), gerar_pacote: vi.fn(), aprovar_pacote: vi.fn(), pedir_capa: vi.fn(), pedir_descricao: vi.fn(),
  url_capa: vi.fn(() => 'http://x/capa.jpg'), obter_montagem: vi.fn(),
  gerar_episodio: vi.fn(), gerar_pendente_episodio: vi.fn(),
  listar_jobs: vi.fn(), retomar_job: vi.fn(), cancelar_job: vi.fn(), descartar_job: vi.fn(), limpar_jobs_concluidos: vi.fn(), historico_jobs: vi.fn(),
}))
vi.mock('@/api_pacote', () => api)
vi.mock('@/api', () => api)

import { PublicacaoPacote } from '@/componentes/episodio/pacote/publicacao_pacote'
import { use_pacote } from '@/componentes/episodio/pacote/use_pacote'
import { reiniciar_fila, useFilaStore, type JobFila } from '@/stores/fila'

const pacote = (extra: Partial<Pacote> = {}): Pacote => ({
  titulos: [], titulo: 'O rio', promessa: 'p', capa_conceito: 'c', capa_texto: 'T', capa_prompt: 'p', capa_variacao: 0, capa_assinatura: null,
  aprovado_em: 1, assinatura_roteiro: null, descricao: '', tags: [], criado_em: 1, atualizado_em: 1, ...extra,
})
const resposta = (p: Pacote): RespostaPacote => ({
  estado: 'aprovado', pacote: p, capa: { existe: false, desatualizada: false }, pasta: null, roteiro_desatualizado: false, exemplos: { titulos: [], ganchos: [] },
})

function Tela({ tem_cenas = true }: { tem_cenas?: boolean }) {
  const p = use_pacote('p1', 1)
  return p.dados ? <PublicacaoPacote pacote={p} tem_cenas={tem_cenas} /> : null
}

let copiar: ReturnType<typeof vi.fn>
beforeEach(() => {
  reiniciar_fila(); vi.clearAllMocks()
  copiar = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: copiar }, configurable: true })
})

describe('PublicacaoPacote', () => {
  it('sem cenas: "Disponível depois do roteiro" e nada de gerar', async () => {
    api.ler_pacote.mockResolvedValue(resposta(pacote()))
    render(<Tela tem_cenas={false} />)
    expect(await screen.findByText('Disponível depois do roteiro')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Gerar descrição e tags/ })).not.toBeInTheDocument()
  })

  it('"Gerar descrição e tags" pede a descrição e põe o job na fila; com job, mostra o progresso', async () => {
    const u = userEvent.setup()
    api.ler_pacote.mockResolvedValue(resposta(pacote()))
    api.pedir_descricao.mockResolvedValue({ jobs: [{ id: 'd1', referencia: 'descricao:p1:ep_1' }] })
    render(<Tela />)
    await u.click(await screen.findByRole('button', { name: 'Gerar descrição e tags' }))
    expect(api.pedir_descricao).toHaveBeenCalledWith('p1', 1)
    act(() => { useFilaStore.getState().aplicar({ id: 'd1', nome: 'gerar_descricao', gpu: null, prioridade: 'interativo', status: 'executando', mensagem: null, sugestao: null, referencia: 'descricao:p1:ep_1' } as JobFila) })
    expect(await screen.findByTestId('progresso-job')).toBeInTheDocument()
  })

  it('contadores da descrição (5.000) e da soma das tags (500)', async () => {
    api.ler_pacote.mockResolvedValue(resposta(pacote({ descricao: 'abc', tags: ['rio', 'mistério'] })))
    render(<Tela />)
    expect(await screen.findByText('3/5000')).toBeInTheDocument()
    expect(screen.getByText('12/500')).toBeInTheDocument()
  })

  it('"Salvar" envia descrição e tags (uma por vírgula, sem vazias)', async () => {
    const u = userEvent.setup()
    api.ler_pacote.mockResolvedValue(resposta(pacote({ descricao: 'a', tags: ['rio'] })))
    api.salvar_pacote.mockResolvedValue(resposta(pacote({ descricao: 'nova', tags: ['rio', 'lago'] })))
    render(<Tela />)
    const d = await screen.findByLabelText('Descrição')
    await u.clear(d); await u.type(d, 'nova')
    const t = screen.getByLabelText('Tags (separadas por vírgula)')
    await u.clear(t); await u.type(t, 'rio, lago, ')
    await u.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(api.salvar_pacote).toHaveBeenCalledWith('p1', 1, { descricao: 'nova', tags: ['rio', 'lago'] })
  })

  it('tags acima de 500 desabilitam "Salvar" com aviso', async () => {
    api.ler_pacote.mockResolvedValue(resposta(pacote({ tags: [] })))
    const u = userEvent.setup()
    render(<Tela />)
    const t = await screen.findByLabelText('Tags (separadas por vírgula)')
    await u.click(t)
    await u.paste('a'.repeat(30) + ','.concat(Array.from({ length: 20 }, () => 'b'.repeat(28)).join(',')))
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled()
    expect(screen.getByText(/mais de 500/)).toBeInTheDocument()
  })

  it('copia título, descrição e tags (separadas por vírgula)', async () => {
    const u = userEvent.setup()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: copiar }, configurable: true }) // o setup troca o clipboard
    api.ler_pacote.mockResolvedValue(resposta(pacote({ descricao: 'Texto', tags: ['rio', 'mistério', 'história'] })))
    render(<Tela />)
    await u.click(await screen.findByRole('button', { name: 'Copiar tags' }))
    expect(copiar).toHaveBeenLastCalledWith('rio, mistério, história')
    await u.click(screen.getByRole('button', { name: 'Copiar título' }))
    expect(copiar).toHaveBeenLastCalledWith('O rio')
    await u.click(screen.getByRole('button', { name: 'Copiar descrição' }))
    expect(copiar).toHaveBeenLastCalledWith('Texto')
  })
})
