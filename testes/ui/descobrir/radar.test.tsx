// Tarefa 6.3 (radar-nichos "Tela Radar"): lista de temas, formulário, apagar com confirmação, aviso
// sem API key e recarga ao fim dos jobs do radar. O tema aberto (6.4) ainda é um marcador.
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SUGESTAO_SEM_MODELO_IA } from '@compartilhado/contratos/modelo_ia'
import type { DetalheTema, ResumoTema, Tema } from '@compartilhado/contratos/radar'
import { useFilaStore, type JobFila } from '@/stores/fila'

const api = vi.hoisted(() => ({
  listar_temas_radar: vi.fn(),
  obter_tema_radar: vi.fn(),
  obter_custo_radar: vi.fn(),
  criar_tema_radar: vi.fn(),
  editar_tema_radar: vi.fn(),
  apagar_tema_radar: vi.fn(),
  listar_provedores: vi.fn(),
  listar_canais: vi.fn(),
  listar_jobs: vi.fn(async () => []),
}))
vi.mock('@/api', () => {
  class ErroApi extends Error {
    status?: number
    sugestao?: string
  }
  return { ...api, ErroApi }
})

import Radar from '@/telas/descobrir/radar'

function resumo(id: string, nome: string, extra: Partial<ResumoTema> = {}): ResumoTema {
  return {
    id, nome, idiomas: ['pt'], palavras_chave: ['história'], exclusoes: [], termos: {}, canal_id: null,
    criado_em: 0, atualizado_em: 0, ultima_busca: null, ...extra,
  }
}

function detalhe(tema: ResumoTema): DetalheTema {
  return { tema: tema as Tema, buscas: [], ranking: {} }
}

function provedores(api_key: boolean) {
  return [{ id: 'youtube', nome: 'YouTube', secao: 'publicacao', testavel: true, campos: [], credenciais: { api_key, oauth: false } }]
}

const misterios = resumo('t1', 'Mistérios históricos', {
  idiomas: ['pt', 'en'],
  canal_id: 'c1',
  ultima_busca: { id: 'b1', concluida_em: new Date(2026, 11, 3, 12).getTime(), oportunidade: 'alta' },
})
const guerras = resumo('t2', 'Guerras esquecidas')

function montar() {
  const router = createMemoryRouter(
    [
      { path: '/descobrir/radar', element: <Radar /> },
      { path: '/configuracoes', element: <p>pagina-configuracoes</p> },
    ],
    { initialEntries: ['/descobrir/radar'] },
  )
  return render(<RouterProvider router={router} />)
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  api.listar_temas_radar.mockResolvedValue([misterios, guerras])
  api.listar_provedores.mockResolvedValue(provedores(true))
  api.listar_canais.mockResolvedValue([{ id: 'c1', nome: 'Canal Dark' }])
  api.obter_tema_radar.mockImplementation(async (id: string) => detalhe(id === 't1' ? misterios : guerras))
  api.obter_custo_radar.mockResolvedValue({ custo: { buscas: 0, unidades: 0 }, cota: { buscas: { usado: 0, limite: 100, saldo: 100 }, unidades: { usado: 0, limite: 10000, saldo: 10000 }, esgotada: false, zera_em: '2026-12-11T08:00:00.000Z' } })
  api.listar_jobs.mockResolvedValue([])
  useFilaStore.setState({ jobs: [] })
})

describe('radar · lista de temas', () => {
  it('mostra idiomas, canal, última busca e oportunidade de cada tema', async () => {
    montar()
    const linha = await screen.findByTestId('tema-t1')
    expect(within(linha).getByText('Mistérios históricos')).toBeInTheDocument()
    expect(within(linha).getByText('Português')).toBeInTheDocument()
    expect(within(linha).getByText('English')).toBeInTheDocument()
    expect(within(linha).getByText('Canal Dark')).toBeInTheDocument()
    expect(within(linha).getByText('Última busca em 03/12/2026')).toBeInTheDocument()
    expect(within(linha).getByText('Oportunidade alta')).toBeInTheDocument()
    expect(within(screen.getByTestId('tema-t2')).getByText('Sem busca ainda')).toBeInTheDocument()
  })

  it('sem temas, convida a criar o primeiro', async () => {
    api.listar_temas_radar.mockResolvedValue([])
    montar()
    expect(await screen.findByText('Nenhum tema ainda. Crie um para descobrir canais.')).toBeInTheDocument()
  })

  it('sem API key, avisa no topo com o link para Configurações', async () => {
    api.listar_provedores.mockResolvedValue(provedores(false))
    montar()
    const aviso = await screen.findByTestId('aviso-sem-chave')
    await userEvent.click(within(aviso).getByRole('link', { name: 'Configurações' }))
    expect(await screen.findByText('pagina-configuracoes')).toBeInTheDocument()
  })

  it('com API key, não mostra o aviso', async () => {
    montar()
    await screen.findByTestId('tema-t1')
    expect(screen.queryByTestId('aviso-sem-chave')).toBeNull()
  })

  it('abre um tema ao clicar no nome', async () => {
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir Guerras esquecidas' }))
    const aberto = await screen.findByTestId('tema-aberto')
    expect(aberto).toHaveTextContent('Guerras esquecidas')
    expect(api.obter_tema_radar).toHaveBeenCalledWith('t2', {})
  })
})

describe('radar · formulário do tema', () => {
  it('cria um tema com palavras-chave, exclusões e idiomas e o põe na lista', async () => {
    const novo = resumo('t3', 'Pirâmides', { idiomas: ['pt', 'en'], palavras_chave: ['egito', 'faraó'], exclusoes: ['turismo'] })
    api.criar_tema_radar.mockResolvedValue(novo)
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Novo tema' }))
    const dialogo = await screen.findByRole('dialog')
    await userEvent.type(within(dialogo).getByLabelText('Nome'), 'Pirâmides')
    await userEvent.type(within(dialogo).getByLabelText('Palavras-chave'), 'egito, faraó')
    await userEvent.type(within(dialogo).getByLabelText('Exclusões'), 'turismo')
    await userEvent.click(within(dialogo).getByRole('checkbox', { name: 'English' }))
    api.listar_temas_radar.mockResolvedValue([misterios, guerras, novo])
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Criar tema' }))
    await waitFor(() =>
      expect(api.criar_tema_radar).toHaveBeenCalledWith({
        nome: 'Pirâmides', palavras_chave: ['egito', 'faraó'], exclusoes: ['turismo'], idiomas: ['pt', 'en'], canal_id: null,
      }),
    )
    expect(await screen.findByTestId('tema-t3')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('só deixa criar com nome e ao menos uma palavra-chave', async () => {
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Novo tema' }))
    const dialogo = await screen.findByRole('dialog')
    const criar = within(dialogo).getByRole('button', { name: 'Criar tema' })
    expect(criar).toBeDisabled()
    await userEvent.type(within(dialogo).getByLabelText('Nome'), 'Pirâmides')
    expect(criar).toBeDisabled()
    await userEvent.type(within(dialogo).getByLabelText('Palavras-chave'), 'egito')
    expect(criar).toBeEnabled()
  })

  it('modelo-padrao 5.4: erro com a sugestão de sem modelo mostra o link para /sistema', async () => {
    api.listar_temas_radar.mockRejectedValue(
      Object.assign(new Error('Nenhum modelo de IA foi escolhido.'), { sugestao: SUGESTAO_SEM_MODELO_IA }),
    )
    montar()
    const alerta = await screen.findByTestId('erro-radar')
    expect(within(alerta).getByRole('link', { name: 'Abrir Sistema' })).toHaveAttribute('href', '/sistema')
  })

  it('mostra o erro da API (nome repetido) dentro do formulário', async () => {
    api.criar_tema_radar.mockRejectedValue(new Error('Já existe um tema com este nome.'))
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Novo tema' }))
    const dialogo = await screen.findByRole('dialog')
    await userEvent.type(within(dialogo).getByLabelText('Nome'), 'Guerras esquecidas')
    await userEvent.type(within(dialogo).getByLabelText('Palavras-chave'), 'guerra')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Criar tema' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Já existe um tema com este nome.')
  })

  it('edita um tema com os dados atuais preenchidos', async () => {
    api.editar_tema_radar.mockResolvedValue({ ...misterios, nome: 'Mistérios do mundo' })
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Mistérios históricos' }))
    const dialogo = await screen.findByRole('dialog')
    const nome = within(dialogo).getByLabelText('Nome')
    expect(nome).toHaveValue('Mistérios históricos')
    expect(within(dialogo).getByLabelText('Palavras-chave')).toHaveValue('história')
    expect(within(dialogo).getByRole('checkbox', { name: 'English' })).toBeChecked()
    await userEvent.clear(nome)
    await userEvent.type(nome, 'Mistérios do mundo')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(api.editar_tema_radar).toHaveBeenCalledWith('t1', {
        nome: 'Mistérios do mundo', palavras_chave: ['história'], exclusoes: [], idiomas: ['pt', 'en'], canal_id: 'c1',
      }),
    )
  })
})

describe('radar · apagar tema', () => {
  it('pede confirmação e só apaga ao confirmar', async () => {
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar Guerras esquecidas' }))
    let dialogo = await screen.findByRole('dialog')
    expect(dialogo).toHaveTextContent('Apaga "Guerras esquecidas", as buscas, os candidatos e as thumbnails. As referências já estudadas ficam.')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    expect(api.apagar_tema_radar).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Apagar Guerras esquecidas' }))
    dialogo = await screen.findByRole('dialog')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Apagar' }))
    await waitFor(() => expect(api.apagar_tema_radar).toHaveBeenCalledWith('t2'))
    await waitFor(() => expect(screen.queryByTestId('tema-t2')).toBeNull())
  })
})

describe('radar · jobs', () => {
  // O store só notifica os observadores nos eventos da stream; o teste captura o observador do hook.
  let observador: ((job: JobFila, anterior: string | null) => void) | null
  beforeEach(() => {
    observador = null
    useFilaStore.setState({ observar: (fn) => { observador = fn; return () => {} } })
  })
  const job = (referencia: string, status: JobFila['status']) => ({ id: 'j1', nome: 'descobrir_canais', referencia, status }) as JobFila

  it('recarrega a lista quando um job do radar termina', async () => {
    montar()
    await screen.findByTestId('tema-t1')
    const antes = api.listar_temas_radar.mock.calls.length
    act(() => observador!(job('radar:t1', 'executando'), 'pendente'))
    expect(api.listar_temas_radar).toHaveBeenCalledTimes(antes)
    act(() => observador!(job('radar:t1', 'concluido'), 'executando'))
    await waitFor(() => expect(api.listar_temas_radar.mock.calls.length).toBe(antes + 1))
  })

  it('recarrega também o tema aberto, só se o job for dele', async () => {
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir Guerras esquecidas' }))
    await screen.findByTestId('tema-aberto')
    const antes = api.obter_tema_radar.mock.calls.length
    act(() => observador!(job('radar:t1', 'concluido'), 'executando'))
    await waitFor(() => expect(api.listar_temas_radar.mock.calls.length).toBeGreaterThan(1))
    expect(api.obter_tema_radar).toHaveBeenCalledTimes(antes)
    act(() => observador!(job('radar:t2:UC1', 'erro'), 'executando'))
    await waitFor(() => expect(api.obter_tema_radar).toHaveBeenCalledTimes(antes + 1))
  })

  it('ignora jobs de outras telas', async () => {
    montar()
    await screen.findByTestId('tema-t1')
    const antes = api.listar_temas_radar.mock.calls.length
    act(() => observador!(job('video:r1:yt1', 'concluido'), 'executando'))
    await new Promise((r) => setTimeout(r, 30))
    expect(api.listar_temas_radar.mock.calls.length).toBe(antes)
  })
})
