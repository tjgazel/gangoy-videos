// Conferência dos cenários integrados do radar-nichos: "Do tema à busca" e "Estudar pelo ranking" (telas reais + hook real, API simulada).
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CandidatoDetalhado, DetalheTema, RespostaCusto, ResumoTema, Tema } from '@compartilhado/contratos/radar'
import { useFilaStore, type JobFila } from '@/stores/fila'

const api = vi.hoisted(() => ({
  listar_temas_radar: vi.fn(),
  obter_tema_radar: vi.fn(),
  obter_custo_radar: vi.fn(),
  criar_tema_radar: vi.fn(),
  editar_tema_radar: vi.fn(),
  gerar_termos_radar: vi.fn(),
  buscar_radar: vi.fn(),
  estudar_candidato_radar: vi.fn(),
  url_thumbnail_radar: (c: string) => `http://api${c}?t=x`,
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

const resumo = (termos: Tema['termos']): ResumoTema => ({
  id: 't9', nome: 'Pirâmides', idiomas: ['pt'], palavras_chave: ['egito'], exclusoes: [],
  termos, canal_id: null, criado_em: 0, atualizado_em: 0, ultima_busca: null,
})
const custo = (buscas: number): RespostaCusto => ({
  custo: { buscas, unidades: buscas * 100 },
  cota: { buscas: { usado: 0, limite: 100, saldo: 100 }, unidades: { usado: 0, limite: 10000, saldo: 10000 }, esgotada: false, zera_em: '2026-12-11T08:00:00.000Z' },
})
const provedores = [{ id: 'youtube', nome: 'YouTube', secao: 'publicacao', testavel: true, campos: [], credenciais: { api_key: true, oauth: false } }]

function candidato(id: string): CandidatoDetalhado {
  return {
    id, tema_id: 't9', canal_yt_id: `UC${id}`, nome: `Canal ${id}`, url: `https://www.youtube.com/channel/UC${id}`, idioma: 'pt', pais: null,
    inscritos: 1000, views_total: 1, num_videos: 5, criado_no_youtube: new Date(Date.now() - 200 * 86_400_000).toISOString(), amostra: [],
    nota: 70, componentes: null, anterior: null, parcial: false, triagem: null, estado: 'novo', referencia_id: null, busca_id: null,
    criado_em: 0, atualizado_em: 0, variacao: { nota: null, inscritos: null }, thumbnails: [],
  }
}

function montar() {
  const router = createMemoryRouter([{ path: '/descobrir/radar', element: <Radar /> }], { initialEntries: ['/descobrir/radar'] })
  return render(<RouterProvider router={router} />)
}

beforeEach(() => {
  for (const f of Object.values(api)) if (typeof f === 'function' && 'mockReset' in f) (f as ReturnType<typeof vi.fn>).mockReset()
  api.listar_temas_radar.mockResolvedValue([])
  api.listar_provedores.mockResolvedValue(provedores)
  api.listar_canais.mockResolvedValue([])
  api.listar_jobs.mockResolvedValue([])
  useFilaStore.setState({ jobs: [] })
})

describe('fluxo do radar', () => {
  it('do tema à busca: cria, gera termos, apaga um, busca; rotas em ordem, custo bate e o progresso aparece', async () => {
    const termos = { pt: ['pirâmides do egito', 'faraós'], en: [] }
    const novo = resumo({ pt: [], en: [] })
    api.criar_tema_radar.mockResolvedValue(novo)
    api.obter_tema_radar.mockResolvedValue({ tema: resumo(termos) as Tema, buscas: [], ranking: {} } satisfies DetalheTema)
    api.obter_custo_radar.mockResolvedValue(custo(2))
    api.gerar_termos_radar.mockResolvedValue({ job: { id: 'j', referencia: 'radar:t9' } })
    api.editar_tema_radar.mockResolvedValue(resumo({ pt: ['pirâmides do egito'], en: [] }))
    api.buscar_radar.mockResolvedValue({})

    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Novo tema' }))
    const dialogo = await screen.findByRole('dialog')
    await userEvent.type(within(dialogo).getByLabelText('Nome'), 'Pirâmides')
    await userEvent.type(within(dialogo).getByLabelText('Palavras-chave'), 'egito')
    api.listar_temas_radar.mockResolvedValue([novo])
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Criar tema' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir Pirâmides' }))
    const aberto = await screen.findByTestId('tema-aberto')
    await within(aberto).findByTestId('painel-cota')

    await userEvent.click(within(aberto).getByRole('button', { name: 'Gerar termos' }))
    api.obter_custo_radar.mockResolvedValue(custo(1))
    await userEvent.click(within(aberto).getByRole('button', { name: 'Remover termo faraós' }))
    await userEvent.click(within(aberto).getByRole('button', { name: 'Salvar termos' }))
    const painel = await within(aberto).findByTestId('painel-cota')
    await waitFor(() => expect(within(painel).getByText(/1 busca/)).toBeInTheDocument())
    await userEvent.click(within(aberto).getByRole('button', { name: 'Buscar' }))

    expect(api.editar_tema_radar).toHaveBeenCalledWith('t9', expect.objectContaining({ termos: { pt: ['pirâmides do egito'] } }))
    const ordem = [api.criar_tema_radar, api.gerar_termos_radar, api.editar_tema_radar, api.buscar_radar].map((f) => f.mock.invocationCallOrder[0])
    expect(ordem.every((n) => n !== undefined)).toBe(true)
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem)
    expect(api.obter_custo_radar).toHaveBeenCalledWith('t9')

    useFilaStore.setState({ jobs: [{ id: 'j1', nome: 'descobrir_canais', referencia: 'radar:t9', status: 'executando', progresso: 40, etapa: 'Lendo canais' } as JobFila] })
    expect(within(await within(aberto).findByTestId('progresso-job')).getByText(/Lendo canais/)).toBeInTheDocument()
  })

  it('estudar pelo ranking: chama a rota, mostra "Em estudo" e o link para a Biblioteca', async () => {
    api.listar_temas_radar.mockResolvedValue([resumo({ pt: ['x'], en: [] })])
    api.obter_tema_radar.mockResolvedValue({ tema: resumo({ pt: ['x'], en: [] }) as Tema, buscas: [], ranking: { pt: [candidato('a')] } } satisfies DetalheTema)
    api.obter_custo_radar.mockResolvedValue(custo(1))
    api.estudar_candidato_radar.mockResolvedValue({ candidato: { ...candidato('a'), estado: 'referencia', referencia_id: 'r1' }, referencia: { id: 'r1' } })

    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir Pirâmides' }))
    const cartao = within(await screen.findByTestId('candidato-a'))
    await userEvent.click(cartao.getByRole('button', { name: 'Estudar' }))
    expect(api.estudar_candidato_radar).toHaveBeenCalledWith('a')
    expect(await cartao.findByText('Em estudo')).toBeInTheDocument()
    expect(cartao.getByRole('link', { name: 'Ver na Biblioteca' })).toHaveAttribute('href', '/descobrir/biblioteca')
  })
})
