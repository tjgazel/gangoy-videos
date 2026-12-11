// vozes-automaticas · 4.5 · "Criar voz" mostra a checagem de cada variação (A, B e C).
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChecagemVoz } from '@compartilhado/contratos/checagem_voz'

const api = vi.hoisted(() => ({
  criar_voz_desenhada: vi.fn(),
  previa_voz_desenhada: vi.fn(),
  checar_voz_local: vi.fn(),
  obter_vozes_padrao: vi.fn(async () => ({ faltam: 0, aviso: null })),
}))
vi.mock('@/api', async (original) => ({ ...(await original<object>()), ...api }))

import { CriarVoz } from '@/componentes/voz/criar_voz'

const ok = { estado: 'ok', valor: null, motivo: null } as const
const aprovada: ChecagemVoz = {
  estado: 'aprovada',
  itens: { idioma: ok, clareza: ok, altura: ok, semelhanca: { ...ok, parecida_com: null } },
}
const em_alerta: ChecagemVoz = {
  estado: 'alerta',
  itens: { ...aprovada.itens, altura: { estado: 'alerta', valor: 140, motivo: 'Voz grave demais para criança (140 Hz).' } },
}

beforeEach(() => {
  vi.clearAllMocks()
  let n = 0
  api.previa_voz_desenhada.mockImplementation(async (c: { semente?: number; descricao: string }) => {
    n++
    return { semente: c.semente ?? 100 + n, wav_base64: `W${n}`, descricao_modelo: c.descricao }
  })
})

async function gerar(props: Partial<React.ComponentProps<typeof CriarVoz>> = {}) {
  const user = userEvent.setup()
  const on_salva = vi.fn()
  render(<CriarVoz on_salva={on_salva} on_fechar={vi.fn()} {...props} />)
  await user.type(screen.getByTestId('nome-voz-desenhada'), 'Minha voz')
  await user.type(screen.getByTestId('descricao-voz'), 'voz grave')
  await user.click(screen.getByTestId('btn-ouvir'))
  return { user, on_salva }
}

describe('checagem no Criar voz', () => {
  it('mostra "Conferindo…" e depois Aprovada / Alerta com motivo, enviando o contexto', async () => {
    let liberar!: (c: ChecagemVoz) => void
    api.checar_voz_local
      .mockImplementationOnce(() => new Promise<ChecagemVoz>((r) => { liberar = r }))
      .mockResolvedValueOnce(em_alerta)
      .mockResolvedValueOnce(aprovada)
    await gerar({ genero_inicial: 'masculino', faixa_inicial: 'crianca', projeto_id: 'p1' })
    await waitFor(() => expect(screen.getByTestId('checagem-variacao-A')).toHaveTextContent('Conferindo…'))
    expect(screen.getByTestId('audio-variacao-A')).toBeInTheDocument()
    liberar(aprovada)
    await waitFor(() => expect(screen.getByTestId('checagem-variacao-A')).toHaveTextContent('Aprovada'))
    await waitFor(() => expect(screen.getByTestId('checagem-variacao-B')).toHaveTextContent('Alerta'))
    expect(screen.getByTestId('checagem-variacao-B')).toHaveTextContent('Voz grave demais para criança (140 Hz).')
    await waitFor(() => expect(screen.getByTestId('checagem-variacao-C')).toHaveTextContent('Aprovada'))
    expect(api.checar_voz_local).toHaveBeenCalledWith(expect.objectContaining({
      wav_base64: 'W1', genero: 'masculino', faixa_etaria: 'crianca', projeto_id: 'p1',
      texto: expect.stringContaining('Olá!'),
    }))
  })

  it('falha da checagem mostra "Não verificada" e não derruba a prévia', async () => {
    api.checar_voz_local.mockRejectedValue(new Error('falhou'))
    await gerar()
    await waitFor(() => expect(screen.getByTestId('checagem-variacao-C')).toHaveTextContent('Não verificada'))
    expect(screen.getByTestId('checagem-variacao-A')).toHaveTextContent('Não verificada')
    expect(screen.getAllByTestId(/^audio-variacao-/)).toHaveLength(3)
    expect(screen.queryByTestId('erro-criar-voz')).toBeNull()
  })

  it('alerta não bloqueia salvar', async () => {
    api.checar_voz_local.mockResolvedValue(em_alerta)
    api.criar_voz_desenhada.mockResolvedValue({ id: 'v1' })
    const { user, on_salva } = await gerar()
    await waitFor(() => expect(screen.getByTestId('checagem-variacao-A')).toHaveTextContent('Alerta'))
    await waitFor(() => expect(screen.getByTestId('btn-salvar-desenhada')).toBeEnabled())
    await user.click(screen.getByTestId('btn-salvar-desenhada'))
    await waitFor(() => expect(on_salva).toHaveBeenCalled())
  })
})
