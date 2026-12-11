// formatos · 5.3 · Tela Formatos: lista (prontos e biblioteca), Novo por três caminhos, job de geração, prontos só leitura e apagar.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { DadosFormato, Formato } from '@compartilhado/contratos/formato'
import type { Referencia } from '@compartilhado/contratos/referencias'

const api = vi.hoisted(() => ({
  listar_formatos: vi.fn(),
  criar_formato: vi.fn(),
  atualizar_formato: vi.fn(),
  apagar_formato: vi.fn(),
  duplicar_formato: vi.fn(),
  gerar_formato_de_referencias: vi.fn(),
  listar_referencias: vi.fn(),
  listar_jobs: vi.fn(),
  retomar_job: vi.fn(),
  cancelar_job: vi.fn(),
  descartar_job: vi.fn(),
  limpar_jobs_concluidos: vi.fn(),
  historico_jobs: vi.fn(),
}))
vi.mock('@/api', () => ({ ...api }))

import Formatos from '@/telas/formatos'
import { fechar_fonte, reiniciar_fila, useFilaStore } from '@/stores/fila'

const dados: DadosFormato = {
  forma: { gancho: 'Cena concreta', promessa_s: 25, fechamento: 'Fecha', ppm: 150, duracao_min: 5 },
  corpo: { tipo: 'livre', orientacao: 'Livre.' },
  falas: 'dialogo',
  tom: 'Humano',
  licoes: [],
  estilo_cena: { proporcao_grafico: 0, proporcao_video_ia: 0.15, graficos: ['cartela'], clima_musica: 'Calma', efeitos: 'frequentes' },
}
function formato(id: string, nome: string, origem: Formato['origem']): Formato {
  return { id, nome, descricao: `Descrição de ${nome}`, origem, referencias_ids: [], dados, origem_campos: { 'forma.ppm': origem === 'pronto' ? 'pronto' : 'medido' }, criado_em: 1, atualizado_em: 1 }
}
const ficcao = formato('pronto:ficcao', 'Ficção com personagens', 'pronto')
const documental = formato('pronto:documental', 'Documental narrado', 'pronto')
const meu = formato('f1', 'Meu formato', 'referencias')

function referencia(id: string, nome: string, com_ficha: boolean): Referencia {
  return {
    id, tipo: 'canal', url: null, nome, idioma: 'pt', estado: 'estudada', erro: null,
    ficha_canal: com_ficha ? ({} as never) : null, criada_em: 0, atualizada_em: 0, videos: [], canais: [],
  }
}

function montar() {
  const router = createMemoryRouter(
    [{ path: '/formatos', element: <Formatos /> }, { path: '/descobrir/biblioteca', element: <p>biblioteca</p> }],
    { initialEntries: ['/formatos'] },
  )
  return render(<RouterProvider router={router} />)
}

beforeEach(() => {
  api.listar_formatos.mockResolvedValue([ficcao, documental, meu])
  api.listar_referencias.mockResolvedValue([])
  api.listar_jobs.mockResolvedValue([])
})
afterEach(() => {
  vi.clearAllMocks()
  fechar_fonte()
  reiniciar_fila()
})

async function abrir_novo(usuario: ReturnType<typeof userEvent.setup>, caminho: string) {
  await usuario.click(await screen.findByRole('button', { name: 'Novo' }))
  const dialogo = await screen.findByRole('dialog')
  await usuario.click(within(dialogo).getByRole('button', { name: caminho }))
  return dialogo
}

describe('Tela Formatos', () => {
  it('lista os prontos e os da biblioteca em grupos', async () => {
    montar()
    const prontos = await screen.findByTestId('grupo-prontos')
    expect(within(prontos).getByText('Ficção com personagens')).toBeInTheDocument()
    expect(within(prontos).getByText('Documental narrado')).toBeInTheDocument()
    expect(within(screen.getByTestId('grupo-biblioteca')).getByText('Meu formato')).toBeInTheDocument()
  })

  it('pronto abre só leitura, sem Salvar nem Apagar, e Duplicar abre a cópia editável', async () => {
    const usuario = userEvent.setup()
    api.duplicar_formato.mockResolvedValue(formato('c1', 'Ficção com personagens (cópia)', 'copia'))
    montar()
    await usuario.click(await screen.findByRole('button', { name: /Ficção com personagens/ }))
    expect(screen.getByLabelText('Palavras por minuto')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Apagar' })).not.toBeInTheDocument()

    api.listar_formatos.mockResolvedValue([ficcao, documental, meu, formato('c1', 'Ficção com personagens (cópia)', 'copia')])
    await usuario.click(screen.getByRole('button', { name: 'Duplicar' }))
    expect(api.duplicar_formato).toHaveBeenCalledWith('pronto:ficcao')
    await waitFor(() => expect(screen.getByLabelText('Palavras por minuto')).toBeEnabled())
    expect(screen.getByLabelText('Nome')).toHaveValue('Ficção com personagens (cópia)')
  })

  it('Novo do zero abre o editor com os valores de Ficção e Salvar cria o formato', async () => {
    const usuario = userEvent.setup()
    api.criar_formato.mockResolvedValue(formato('z1', 'Meu zero', 'zero'))
    montar()
    await abrir_novo(usuario, 'Do zero')
    await usuario.click(screen.getByRole('button', { name: 'Começar do zero' }))
    expect(screen.getByLabelText('Palavras por minuto')).toHaveValue(150)
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Meu zero' } })
    await usuario.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(api.criar_formato).toHaveBeenCalledWith({ nome: 'Meu zero', descricao: '', dados })
  })

  it('Novo de referências sem nenhuma com ficha mostra o aviso com o link e Gerar desabilitado', async () => {
    const usuario = userEvent.setup()
    api.listar_referencias.mockResolvedValue([referencia('r1', 'Canal sem ficha', false)])
    montar()
    const dialogo = await abrir_novo(usuario, 'De referências')
    expect(await within(dialogo).findByRole('link', { name: /Biblioteca/ })).toHaveAttribute('href', '/descobrir/biblioteca')
    expect(within(dialogo).getByRole('button', { name: 'Gerar' })).toBeDisabled()
    expect(within(dialogo).queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('Novo de referências: escolhe até 3 com ficha, gera, acompanha o job e abre o formato gerado', async () => {
    const usuario = userEvent.setup()
    api.listar_referencias.mockResolvedValue([
      referencia('r1', 'Canal A', true), referencia('r2', 'Canal B', true), referencia('r3', 'Canal C', true),
      referencia('r4', 'Canal D', true), referencia('r5', 'Sem ficha', false),
    ])
    api.gerar_formato_de_referencias.mockResolvedValue({ job: { id: 'j1', referencia: 'formato:r1+r2' } })
    montar()
    const dialogo = await abrir_novo(usuario, 'De referências')
    expect(await within(dialogo).findAllByRole('checkbox')).toHaveLength(4)
    expect(within(dialogo).getByRole('button', { name: 'Gerar' })).toBeDisabled()
    for (const nome of ['Canal A', 'Canal B', 'Canal C']) await usuario.click(within(dialogo).getByRole('checkbox', { name: nome }))
    expect(within(dialogo).getByRole('checkbox', { name: 'Canal D' })).toBeDisabled()
    await usuario.click(within(dialogo).getByRole('checkbox', { name: 'Canal C' }))
    await usuario.click(within(dialogo).getByRole('button', { name: 'Gerar' }))
    expect(api.gerar_formato_de_referencias).toHaveBeenCalledWith(['r1', 'r2'])

    const andamento = await screen.findByTestId('geracao-formato')
    expect(andamento).toHaveTextContent(/Gerando/)
    const gerado = formato('g1', 'Formato gerado', 'referencias')
    api.listar_formatos.mockResolvedValue([ficcao, documental, meu, gerado])
    act(() => {
      useFilaStore.getState().aplicar({ id: 'j1', nome: 'gerar_formato', gpu: 'ollama', prioridade: 'batch', status: 'concluido', mensagem: null, sugestao: null, referencia: 'formato:r1+r2' })
    })
    await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveValue('Formato gerado'))
    expect(screen.queryByTestId('geracao-formato')).not.toBeInTheDocument()
  })

  it('job de geração com erro mostra a mensagem', async () => {
    const usuario = userEvent.setup()
    api.listar_referencias.mockResolvedValue([referencia('r1', 'Canal A', true)])
    api.gerar_formato_de_referencias.mockResolvedValue({ job: { id: 'j2', referencia: 'formato:r1' } })
    montar()
    const dialogo = await abrir_novo(usuario, 'De referências')
    await usuario.click(await within(dialogo).findByRole('checkbox', { name: 'Canal A' }))
    await usuario.click(within(dialogo).getByRole('button', { name: 'Gerar' }))
    await screen.findByTestId('geracao-formato')
    act(() => {
      useFilaStore.getState().aplicar({ id: 'j2', nome: 'gerar_formato', gpu: 'ollama', prioridade: 'batch', status: 'erro', mensagem: 'O modelo não respondeu.', sugestao: null, referencia: 'formato:r1' })
    })
    expect(await screen.findByText('O modelo não respondeu.')).toBeInTheDocument()
  })

  it('Novo por duplicar um pronto cria a cópia e abre o editor dela', async () => {
    const usuario = userEvent.setup()
    api.duplicar_formato.mockResolvedValue(formato('c2', 'Documental narrado (cópia)', 'copia'))
    montar()
    const dialogo = await abrir_novo(usuario, 'Duplicar um pronto')
    await usuario.selectOptions(within(dialogo).getByLabelText('Formato pronto'), 'pronto:documental')
    api.listar_formatos.mockResolvedValue([ficcao, documental, meu, formato('c2', 'Documental narrado (cópia)', 'copia')])
    await usuario.click(within(dialogo).getByRole('button', { name: 'Criar cópia' }))
    expect(api.duplicar_formato).toHaveBeenCalledWith('pronto:documental')
    await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveValue('Documental narrado (cópia)'))
  })

  it('editar e salvar envia nome, descrição e dados', async () => {
    const usuario = userEvent.setup()
    api.atualizar_formato.mockResolvedValue({ ...meu, dados: { ...dados, forma: { ...dados.forma, ppm: 170 } } })
    montar()
    await usuario.click(await screen.findByRole('button', { name: /Meu formato/ }))
    fireEvent.change(screen.getByLabelText('Palavras por minuto'), { target: { value: '170' } })
    expect(screen.getByTestId('origem-forma.ppm')).toHaveTextContent('você')
    await usuario.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(api.atualizar_formato).toHaveBeenCalledWith('f1', { nome: 'Meu formato', descricao: 'Descrição de Meu formato', dados: { ...dados, forma: { ...dados.forma, ppm: 170 } } })
  })

  it('apagar pede confirmação dizendo que as séries não mudam e remove da lista', async () => {
    const usuario = userEvent.setup()
    api.apagar_formato.mockResolvedValue(undefined)
    montar()
    await usuario.click(await screen.findByRole('button', { name: /Meu formato/ }))
    await usuario.click(screen.getByRole('button', { name: 'Apagar' }))
    const confirmacao = await screen.findByRole('dialog')
    expect(confirmacao).toHaveTextContent(/séries.*não mudam/i)
    expect(api.apagar_formato).not.toHaveBeenCalled()
    api.listar_formatos.mockResolvedValue([ficcao, documental])
    await usuario.click(within(confirmacao).getByRole('button', { name: 'Apagar formato' }))
    expect(api.apagar_formato).toHaveBeenCalledWith('f1')
    await waitFor(() => expect(within(screen.getByTestId('grupo-biblioteca')).queryByText('Meu formato')).not.toBeInTheDocument())
  })
})
