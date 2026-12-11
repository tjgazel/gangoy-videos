// pacote-publicacao · 6.2 · Rascunho do pacote na tela: variações, contadores, avisos, motivo e aprovação.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Pacote, RespostaPacote } from '@compartilhado/contratos/pacote'

const api = vi.hoisted(() => ({
  ler_pacote: vi.fn(), salvar_pacote: vi.fn(), gerar_pacote: vi.fn(), aprovar_pacote: vi.fn(), pedir_capa: vi.fn(), pedir_descricao: vi.fn(),
  listar_jobs: vi.fn(), retomar_job: vi.fn(), cancelar_job: vi.fn(), descartar_job: vi.fn(), limpar_jobs_concluidos: vi.fn(), historico_jobs: vi.fn(),
}))
vi.mock('@/api_pacote', () => api)
vi.mock('@/api', () => api)

import { RascunhoPacote } from '@/componentes/episodio/pacote/rascunho_pacote'
import { use_pacote } from '@/componentes/episodio/pacote/use_pacote'
import { reiniciar_fila, useFilaStore } from '@/stores/fila'

const pacote = (extra: Partial<Pacote> = {}): Pacote => ({
  titulos: ['O rio que engoliu a cidade', 'Ninguém voltou do rio escuro', 'O segredo do rio proibido', 'A noite em que o rio parou', 'Por que o rio sumiu?'],
  titulo: null, promessa: 'Você vai descobrir o que houve.', capa_conceito: 'Um rio escuro à noite', capa_texto: 'O RIO PROIBIDO',
  capa_prompt: 'dark river at night', capa_variacao: 0, capa_assinatura: null, aprovado_em: null, assinatura_roteiro: null,
  descricao: '', tags: [], criado_em: 1, atualizado_em: 1, ...extra,
})
const resposta = (p: Pacote, estado: RespostaPacote['estado'] = 'rascunho'): RespostaPacote => ({
  estado, pacote: p, capa: { existe: false, desatualizada: false }, pasta: null, roteiro_desatualizado: false,
  exemplos: { titulos: ['Título de exemplo A'], ganchos: ['Gancho de exemplo'] },
})

function Montado({ dados }: { dados: RespostaPacote }) {
  const p = use_pacote('p1', 1)
  return <RascunhoPacote pacote={dados.pacote!} exemplos={dados.exemplos} ocupado={p.ocupado} on_salvar={p.salvar} on_aprovar={p.aprovar} />
}

beforeEach(() => { reiniciar_fila(); vi.clearAllMocks(); api.ler_pacote.mockResolvedValue(resposta(pacote())) })

describe('RascunhoPacote', () => {
  it('mostra as 5 variações, a promessa, o conceito, o texto da capa e os exemplos das referências', () => {
    render(<Montado dados={resposta(pacote())} />)
    expect(screen.getAllByRole('radio')).toHaveLength(5)
    expect(screen.getByLabelText('Promessa do episódio')).toHaveValue('Você vai descobrir o que houve.')
    expect(screen.getByLabelText('Conceito da capa')).toHaveValue('Um rio escuro à noite')
    expect(screen.getByLabelText('Texto da capa')).toHaveValue('O RIO PROIBIDO')
    expect(screen.getByTestId('capa-texto-contador')).toHaveTextContent('14/28')
    expect(screen.getByText('Exemplos das referências')).toBeInTheDocument()
    expect(screen.getByText('Título de exemplo A')).toBeInTheDocument()
    expect(screen.getByLabelText(/Prompt da imagem da capa/)).toHaveValue('dark river at night')
    expect(screen.getByText('Avançado')).toBeInTheDocument()
  })

  it('sem exemplos, não mostra a seção de exemplos', () => {
    const r = resposta(pacote()); r.exemplos = { titulos: [], ganchos: [] }
    render(<Montado dados={r} />)
    expect(screen.queryByText('Exemplos das referências')).not.toBeInTheDocument()
  })

  it('título à mão: contador, aviso acima de 70 e limite de 100', async () => {
    const u = userEvent.setup()
    render(<Montado dados={resposta(pacote())} />)
    const campo = screen.getByLabelText('Título do episódio')
    expect(screen.getByTestId('titulo-contador')).toHaveTextContent('0/100')
    expect(screen.queryByTestId('titulo-aviso')).not.toBeInTheDocument()
    await u.type(campo, 'a'.repeat(70))
    expect(screen.queryByTestId('titulo-aviso')).not.toBeInTheDocument()
    await u.type(campo, 'b')
    expect(screen.getByTestId('titulo-aviso')).toHaveTextContent('70')
    expect(campo).toHaveAttribute('maxlength', '100')
    expect(screen.getByTestId('titulo-contador')).toHaveTextContent('71/100')
  })

  it('"Aprovar e escrever o roteiro" fica desabilitado com o motivo até haver título', async () => {
    const u = userEvent.setup()
    render(<Montado dados={resposta(pacote())} />)
    const botao = screen.getByRole('button', { name: 'Aprovar e escrever o roteiro' })
    expect(botao).toBeDisabled()
    expect(screen.getByTestId('aprovar-motivo')).toHaveTextContent('o título')
    await u.click(screen.getByTestId('titulo-variacao-1'))
    expect(botao).toBeEnabled()
    expect(screen.queryByTestId('aprovar-motivo')).not.toBeInTheDocument()
    await u.clear(screen.getByLabelText('Promessa do episódio'))
    expect(botao).toBeDisabled()
    expect(screen.getByTestId('aprovar-motivo')).toHaveTextContent('a promessa')
  })

  it('escolher a segunda variação e aprovar salva, aprova e aplica o job na fila', async () => {
    const u = userEvent.setup()
    api.salvar_pacote.mockResolvedValue(resposta(pacote({ titulo: 'Ninguém voltou do rio escuro' })))
    api.aprovar_pacote.mockResolvedValue({ ...resposta(pacote(), 'aprovado'), jobs: [{ id: 'jr', referencia: 'enredo:p1:ep_1' }] })
    render(<Montado dados={resposta(pacote())} />)
    await u.click(screen.getByTestId('titulo-variacao-2'))
    expect(screen.getByTestId('titulo-variacao-2')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByLabelText('Título do episódio')).toHaveValue('Ninguém voltou do rio escuro')
    await u.click(screen.getByRole('button', { name: 'Aprovar e escrever o roteiro' }))
    await waitFor(() => expect(api.aprovar_pacote).toHaveBeenCalledWith('p1', 1))
    expect(api.salvar_pacote).toHaveBeenCalledWith('p1', 1, expect.objectContaining({ titulo: 'Ninguém voltou do rio escuro', promessa: 'Você vai descobrir o que houve.', capa_texto: 'O RIO PROIBIDO' }))
    expect(api.salvar_pacote.mock.invocationCallOrder[0]).toBeLessThan(api.aprovar_pacote.mock.invocationCallOrder[0])
    expect(useFilaStore.getState().jobs.some((j) => j.id === 'jr')).toBe(true)
  })

  it('se salvar falha, não aprova', async () => {
    const u = userEvent.setup()
    api.salvar_pacote.mockRejectedValue(new Error('Dados do pacote inválidos.'))
    render(<Montado dados={resposta(pacote({ titulo: 'Já escolhido' }))} />)
    await u.click(screen.getByRole('button', { name: 'Aprovar e escrever o roteiro' }))
    await waitFor(() => expect(api.salvar_pacote).toHaveBeenCalled())
    expect(api.aprovar_pacote).not.toHaveBeenCalled()
  })
})
