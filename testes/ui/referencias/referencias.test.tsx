// Tarefa 4.4 (frontend-react) · Tela Referências e FichaReferencia (porte de testes/ui/referencias.test.ts
// e testes/ui/ficha_referencia.test.ts).
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FichaCanal, FichaVideo, Referencia, VideoReferencia } from '@compartilhado/contratos/referencias'
import type { PerfilNarrador } from '@compartilhado/contratos/narrador'
import { API_BASE } from '@/config'
import { useFilaStore } from '@/stores/fila'

const api = vi.hoisted(() => ({
  listar_referencias: vi.fn(),
  obter_referencia: vi.fn(),
  cadastrar_referencia: vi.fn(),
  enviar_arquivo_referencia: vi.fn(),
  definir_selecao_referencia: vi.fn(),
  estudar_referencia: vi.fn(),
  excluir_referencia: vi.fn(),
  listar_jobs: vi.fn(async () => []),
}))
vi.mock('@/api', () => {
  class ErroApi extends Error {
    status?: number
    sugestao?: string
  }
  return { ...api, ErroApi }
})

import Referencias from '@/telas/referencias'
import { FichaReferencia } from '@/componentes/referencias/ficha_referencia'
import { linhas_narrador } from '@/componentes/referencias/formatacao'

function video(n: number, selecionado: boolean): VideoReferencia {
  return {
    id: `v${n}`, referencia_id: 'r1', video_id: `yt${n}`, titulo: `Vídeo ${n}`, duracao_s: 65 + n, views: 1000 * n,
    publicado_em: '2026-01-02T00:00:00Z', selecionado, estado: 'pendente', erro: null, ficha: null, atualizada_em: 0,
  }
}

function referencia(videos: VideoReferencia[], estado: Referencia['estado'] = 'pronta'): Referencia {
  return {
    id: 'r1', tipo: 'canal', url: 'https://www.youtube.com/@canal', nome: 'Canal Dark', idioma: 'pt', estado,
    erro: null, ficha_canal: null, criada_em: 0, atualizada_em: 0, videos, canais: [],
  }
}

function montar() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <Referencias /> },
      { path: '/canais/:id', element: <p>pagina-canal</p> },
    ],
    { initialEntries: ['/'] },
  )
  return { router, ...render(<RouterProvider router={router} />) }
}

let erro: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  api.listar_referencias.mockResolvedValue([])
  api.listar_jobs.mockResolvedValue([])
  useFilaStore.setState({ jobs: [] })
  localStorage.clear()
  erro = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  expect(erro).not.toHaveBeenCalled()
  erro.mockRestore()
})

describe('referencias', () => {
  it('vídeo sem data aparece como anterior ao mais antigo datado', async () => {
    const sem_data = { ...video(3, false), publicado_em: null }
    const antigo = { ...video(2, false), publicado_em: '2022-11-04T12:00:00Z' }
    const ref = referencia([video(1, true), antigo, sem_data])
    api.listar_referencias.mockResolvedValue([ref])
    api.obter_referencia.mockResolvedValue(ref)
    const { container } = montar()
    expect(await screen.findByText('antes de 04/11/2022')).toBeInTheDocument()
    expect(container.textContent).not.toContain('title=')
    expect(container.textContent).not.toContain('data-testid=')
  })

  it('Canais vinculados na referência: a linha mostra o nome do canal com link', async () => {
    const vinculada = { ...referencia([video(1, true)]), canais: [{ id: 'c1', nome: 'Gangoy Mistérios' }] }
    const solta = { ...referencia([video(2, true)]), id: 'r2', nome: 'Outro Canal' }
    api.listar_referencias.mockResolvedValue([vinculada, solta])
    montar()
    const linhas = await screen.findAllByTestId('linha-referencia')
    expect(linhas).toHaveLength(2)
    const canais = within(linhas[0]).getByTestId('canais-referencia')
    expect(canais).toHaveTextContent('Usada em')
    expect(linhas[0]).toHaveTextContent('Gangoy Mistérios')
    expect(within(canais).getByRole('link', { name: 'Gangoy Mistérios' })).toHaveAttribute('href', '/canais/c1')
    expect(within(linhas[1]).queryByTestId('canais-referencia')).toBeNull()
  })

  it('reabre a referência que estava aberta depois de recarregar', async () => {
    const r1 = referencia([video(1, true)])
    const r2 = { ...referencia([video(2, true)]), id: 'r2', nome: 'Outro Canal' }
    api.listar_referencias.mockResolvedValue([r1, r2])
    api.obter_referencia.mockImplementation(async (id: string) => (id === 'r2' ? r2 : r1))
    const primeira = montar()
    await screen.findAllByTestId('linha-referencia')
    expect(screen.queryByTestId('detalhe-referencia')).toBeNull()
    await userEvent.click(screen.getAllByTestId('abrir-referencia')[1])
    await screen.findByTestId('detalhe-referencia')
    primeira.unmount()

    montar()
    const detalhe = await screen.findByTestId('detalhe-referencia')
    await waitFor(() => expect(detalhe).toHaveTextContent('Vídeo 2'))
  })

  it('Estudar pela tela: cadastra o link, ajusta a seleção e chama seleção e estudo em ordem', async () => {
    const ref = referencia([video(1, true), video(2, true), video(3, false)])
    api.cadastrar_referencia.mockResolvedValue(ref)
    api.obter_referencia.mockResolvedValue(ref)
    api.definir_selecao_referencia.mockResolvedValue(ref)
    api.estudar_referencia.mockResolvedValue({ jobs: 2 })
    montar()
    await waitFor(() => expect(api.listar_referencias).toHaveBeenCalled())

    await userEvent.type(screen.getByTestId('campo-link-referencia'), 'https://www.youtube.com/@canal')
    await userEvent.click(screen.getByTestId('btn-adicionar-referencia'))
    await waitFor(() => expect(api.cadastrar_referencia).toHaveBeenCalledWith('https://www.youtube.com/@canal'))

    const linha = await screen.findByTestId('linha-referencia')
    expect(linha).toHaveTextContent('Canal Dark')
    expect(linha).toHaveTextContent('0 de 2 estudados · 3 vídeos')

    const caixas = await screen.findAllByTestId('selecao-video')
    expect(caixas).toHaveLength(3)
    expect(screen.getByText('01:06')).toBeInTheDocument()
    await userEvent.click(caixas[0]) // desmarca o 1
    await userEvent.click(caixas[2]) // marca o 3
    expect(screen.getByTestId('contador-selecao')).toHaveTextContent('2 de 1–10')

    await userEvent.click(screen.getByTestId('btn-estudar-referencia'))
    await waitFor(() => expect(api.estudar_referencia).toHaveBeenCalledWith('r1'))
    expect(api.definir_selecao_referencia).toHaveBeenCalledWith('r1', ['yt2', 'yt3'])
    expect(api.definir_selecao_referencia.mock.invocationCallOrder[0]).toBeLessThan(api.estudar_referencia.mock.invocationCallOrder[0])
    expect(screen.getByTestId('area-ficha')).toBeInTheDocument()
  })

  it('sem mudança na seleção, Estudar não salva a seleção', async () => {
    const ref = referencia([video(1, true)])
    api.listar_referencias.mockResolvedValue([ref])
    api.obter_referencia.mockResolvedValue(ref)
    api.estudar_referencia.mockResolvedValue({ jobs: 1 })
    montar()
    await userEvent.click(await screen.findByTestId('btn-estudar-referencia'))
    await waitFor(() => expect(api.estudar_referencia).toHaveBeenCalledWith('r1'))
    expect(api.definir_selecao_referencia).not.toHaveBeenCalled()
  })

  it('o 409 da ferramenta de download aparece no alerta com a mensagem da API', async () => {
    api.cadastrar_referencia.mockRejectedValue(
      Object.assign(new Error('Instale a ferramenta de download de vídeos em Sistema.'), { status: 409 }),
    )
    montar()
    await waitFor(() => expect(api.listar_referencias).toHaveBeenCalled())
    await userEvent.type(screen.getByTestId('campo-link-referencia'), 'https://youtu.be/abc')
    await userEvent.click(screen.getByTestId('btn-adicionar-referencia'))
    const alerta = await screen.findByTestId('erro-referencias')
    expect(alerta).toHaveTextContent('Instale a ferramenta de download de vídeos em Sistema.')
    await userEvent.click(screen.getByRole('button', { name: 'Fechar alerta' }))
    expect(screen.queryByTestId('erro-referencias')).toBeNull()
  })

  it('seleção acima de 10 desabilita o Estudar', async () => {
    const ref = referencia(Array.from({ length: 11 }, (_, i) => video(i + 1, i < 10)))
    api.listar_referencias.mockResolvedValue([ref])
    api.obter_referencia.mockResolvedValue(ref)
    montar()
    const botao = await screen.findByTestId('btn-estudar-referencia')
    expect(botao).toBeEnabled()
    await userEvent.click(screen.getAllByTestId('selecao-video')[10])
    expect(screen.getByTestId('contador-selecao')).toHaveTextContent('11 de 1–10')
    expect(screen.getByTestId('btn-estudar-referencia')).toBeDisabled()
  })

  it('recarrega a referência a cada 3 s enquanto estuda e para no unmount', async () => {
    const ref = referencia([video(1, true)], 'estudando')
    api.listar_referencias.mockResolvedValue([ref])
    api.obter_referencia.mockResolvedValue(ref)
    vi.useFakeTimers()
    const { unmount } = montar()
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByTestId('linha-referencia')).toBeInTheDocument()
    const antes = api.obter_referencia.mock.calls.length
    await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
    expect(api.obter_referencia.mock.calls.length).toBeGreaterThan(antes)
    unmount()
    const depois = api.obter_referencia.mock.calls.length
    await vi.advanceTimersByTimeAsync(9000)
    expect(api.obter_referencia.mock.calls.length).toBe(depois)
  })

  it('excluir pede confirmação e remove a referência', async () => {
    const ref = referencia([video(1, true)])
    api.listar_referencias.mockResolvedValue([ref])
    api.obter_referencia.mockResolvedValue(ref)
    api.excluir_referencia.mockResolvedValue(undefined)
    montar()
    await userEvent.click(await screen.findByTestId('excluir-referencia'))
    const dialogo = await screen.findByRole('dialog')
    expect(dialogo).toHaveTextContent('Apaga "Canal Dark", as fichas e os quadros guardados.')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(api.excluir_referencia).toHaveBeenCalledWith('r1'))
    await waitFor(() => expect(screen.queryByTestId('linha-referencia')).toBeNull())
  })

  it('mostra o % do job do vídeo que está sendo estudado', async () => {
    const v = { ...video(1, true), estado: 'estudando' as const }
    const ref = referencia([v], 'estudando')
    api.listar_referencias.mockResolvedValue([ref])
    api.obter_referencia.mockResolvedValue(ref)
    useFilaStore.setState({
      jobs: [{ id: 'j1', tipo: 'estudar_video', status: 'executando', progresso: 40, referencia: 'video:r1:yt1' } as never],
    })
    montar()
    expect(await screen.findByTestId('video-yt1')).toHaveTextContent('Estudando 40%')
  })
  it('Estudar de novo: o botão aparece na referência estudada e chama a API com refazer: true', async () => {
    const v = { ...video(1, true), estado: 'estudado' as const }
    const ref = referencia([v], 'estudada')
    api.listar_referencias.mockResolvedValue([ref])
    api.obter_referencia.mockResolvedValue(ref)
    api.estudar_referencia.mockResolvedValue({ jobs: 1 })
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Estudar de novo' }))
    await waitFor(() => expect(api.estudar_referencia).toHaveBeenCalledWith('r1', { refazer: true }))
    await waitFor(() => expect(api.obter_referencia).toHaveBeenCalledWith('r1'))
  })

  it('Estudar de novo: a linha passa a mostrar o progresso do estudo', async () => {
    const v = { ...video(1, true), estado: 'estudado' as const }
    const estudada = referencia([v], 'estudada')
    const refazendo = referencia([{ ...v, estado: 'estudando' as const }], 'estudando')
    api.listar_referencias.mockResolvedValue([estudada])
    api.obter_referencia.mockResolvedValue(estudada)
    api.estudar_referencia.mockImplementation(async () => { api.obter_referencia.mockResolvedValue(refazendo); return { jobs: 1 } })
    useFilaStore.setState({
      jobs: [{ id: 'j1', tipo: 'estudar_video', status: 'executando', progresso: 40, referencia: 'video:r1:yt1' } as never],
    })
    montar()
    expect(screen.queryByLabelText('Progresso de Canal Dark')).toBeNull()
    await userEvent.click(await screen.findByRole('button', { name: 'Estudar de novo' }))
    await waitFor(() => expect(api.estudar_referencia).toHaveBeenCalledWith('r1', { refazer: true }))
    expect(await screen.findByLabelText('Progresso de Canal Dark')).toBeInTheDocument()
    expect(within(screen.getByTestId('linha-referencia')).getByText('Estudando')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Estudar de novo' })).toBeNull()
  })

  it('Estudar de novo: referência ainda não estudada não mostra o botão', async () => {
    const ref = referencia([video(1, true)], 'pronta')
    api.listar_referencias.mockResolvedValue([ref])
    montar()
    await screen.findByTestId('linha-referencia')
    expect(screen.queryByRole('button', { name: 'Estudar de novo' })).toBeNull()
  })
})

// ---- FichaReferencia ----
function ficha_video(extra: Partial<FichaVideo> = {}): FichaVideo {
  return {
    medidos: {
      duracao_s: 125, planos: 40, duracao_media_plano_s: 3.1, cortes_por_minuto: 19.2, palavras_por_minuto: null,
      idioma: 'en', lufs: -14.2, silencio_percentual: 8, trilha_percentual: 75,
    },
    descritos: {
      estilo_visual: 'Animação 2D chapada', personagem_fixo: true, texto_na_tela: 'Legendas grandes', paleta: 'Tons pastel',
      estrutura: 'Gancho, conflito, virada', gancho: { tempo_s: 3, texto: 'Pergunta direta ao público' },
      primeira_virada: { tempo_s: 65, texto: 'O vilão aparece' }, tom: 'Bem-humorado', transicoes: 'Cortes secos',
    },
    fala_medida: false,
    licoes: ['Lição 1', 'Lição 2', 'Lição 3', 'Lição 4', 'Lição 5'],
    como_reproduzir: 'Use planos curtos e gancho nos 3 primeiros segundos.',
    quadros: ['quadro_001.jpg', 'quadro_002.jpg', 'quadro_003.jpg'],
    ...extra,
  }
}
function video_ficha(ficha: FichaVideo | null): VideoReferencia {
  return {
    id: 'v1', referencia_id: 'r1', video_id: 'abc123', titulo: 'Vídeo de teste', duracao_s: 125, views: 1000,
    publicado_em: null, selecionado: true, estado: ficha ? 'estudado' : 'pendente', erro: null, ficha, atualizada_em: 1,
  }
}
const canal: FichaCanal = {
  padrao: ['Abertura com pergunta'], variacoes: ['Às vezes sem narração'],
  medias: { duracao_s: 610, cortes_por_minuto: 12.5, palavras_por_minuto: 150, lufs: null }, licoes: ['Ritmo acelerado'],
}
function ref_ficha(ficha_canal: FichaCanal | null, videos: VideoReferencia[]): Referencia {
  return { ...referencia(videos, 'estudada'), nome: 'Canal X', idioma: 'en', ficha_canal }
}

describe('ficha_referencia', () => {
  it('ficha_do_canal_com_medias_e_listas', () => {
    const { container } = render(<FichaReferencia referencia={ref_ficha(canal, [])} />)
    const fc = screen.getByTestId('ficha-canal')
    for (const t of ['10:10', '12,5', '150', 'não medido', 'Padrão', 'Abertura com pergunta', 'Variações', 'Às vezes sem narração', 'Lições', 'Ritmo acelerado'])
      expect(fc).toHaveTextContent(t)
    expect(screen.queryByTestId('ficha-video')).toBeNull()
    expect(container.textContent).not.toContain('title=')
    expect(container.textContent).not.toContain('data-testid=')
  })

  it('ficha_do_video_com_fala_nao_medida_gancho_licoes_e_quadros', async () => {
    render(<FichaReferencia referencia={ref_ficha(null, [video_ficha(ficha_video()), video_ficha(null)])} />)
    const fv = screen.getAllByTestId('ficha-video')
    expect(fv).toHaveLength(1)
    for (const t of ['Vídeo de teste', 'fala não medida', '00:03', 'Pergunta direta ao público', '01:05', '-14,2', 'Use planos curtos'])
      expect(fv[0]).toHaveTextContent(t)
    for (let i = 1; i <= 5; i++) expect(fv[0]).toHaveTextContent(`Lição ${i}`)
    const imgs = within(fv[0]).getAllByRole('img', { hidden: true })
    expect(imgs).toHaveLength(3)
    expect(imgs[0]).toHaveAttribute('src', `${API_BASE}/api/referencias/r1/quadros/abc123/quadro_001.jpg`)
    expect(imgs[0]).toHaveAttribute('loading', 'lazy')
    expect(imgs[0].getAttribute('alt')).toContain('Vídeo de teste')
    expect(screen.queryByTestId('ficha-canal')).toBeNull()

    await userEvent.click(screen.getAllByTestId('quadro-ficha', { hidden: true } as never)[1])
    const ampliado = await screen.findByTestId('quadro-ampliado')
    expect(ampliado).toHaveAttribute('src', `${API_BASE}/api/referencias/r1/quadros/abc123/quadro_002.jpg`)
  })

  it('lufs_nulo_no_video_mostra_nao_medido', () => {
    const f = ficha_video()
    f.medidos.lufs = null
    render(<FichaReferencia referencia={ref_ficha(null, [video_ficha(f)])} />)
    expect(screen.getByTestId('ficha-video')).toHaveTextContent('não medido')
  })

  it('rótulo de entonação: 4,9 a 6,6 st é Moderada; abaixo de 4 Calma; acima de 7,5 Expressiva', () => {
    const base = { genero: 'masculino', faixa_etaria: 'adulto', altura_hz: 120, ppm_fala: 130, tom: 'grave', sotaque: 'brasileiro', videos: 1 } as const
    const rotulo = (st: number) => linhas_narrador({ ...base, variacao_st: st }).find((l) => l.rotulo === 'Entonação')!.valor
    expect([3.4, 4.9, 5.9, 6.6, 8].map(rotulo)).toEqual(['Calma', 'Moderada', 'Moderada', 'Moderada', 'Expressiva'])
  })

  it('narrador_na_ficha_do_canal_com_rotulos_e_marcas_de_presumido', () => {
    const narrador = {
      genero: 'masculino', faixa_etaria: 'adulto', altura_hz: 120, variacao_st: 3, ppm_fala: 152,
      tom: 'grave e calmo', sotaque: 'brasileiro', videos: 3,
    } as const
    render(<FichaReferencia referencia={ref_ficha({ ...canal, narrador }, [])} />)
    const fc = screen.getByTestId('ficha-canal')
    for (const t of ['Masculino', 'Adulto (presumida)', '120 Hz', '152 palavras por minuto', 'Brasileiro (presumido)', 'grave e calmo'])
      expect(fc).toHaveTextContent(t)
    expect(fc).not.toHaveTextContent('Narrador não medido')
  })

  it('narrador_na_ficha_do_video_mostra_indefinido_como_nao_medido_e_nunca_o_timbre', () => {
    const narrador = {
      genero: null, faixa_etaria: 'adulto', altura_hz: null, variacao_st: null, ppm_fala: null,
      tom: '', sotaque: null, timbre: [11.5, 22.5], trechos: 4,
    } satisfies PerfilNarrador
    render(<FichaReferencia referencia={ref_ficha(null, [video_ficha(ficha_video({ narrador }))])} />)
    const fv = screen.getByTestId('ficha-video')
    expect(fv).toHaveTextContent('Gênero: não medido')
    expect(fv).toHaveTextContent('Altura: não medido')
    expect(fv).toHaveTextContent('Sotaque: não medido')
    expect(fv).not.toHaveTextContent('11,5')
    expect(fv).not.toHaveTextContent('22.5')
    expect(fv).not.toHaveTextContent('timbre')
  })

  it('ficha_antiga_sem_narrador_mostra_narrador_nao_medido', () => {
    render(<FichaReferencia referencia={ref_ficha(canal, [video_ficha(ficha_video())])} />)
    expect(screen.getByTestId('ficha-canal')).toHaveTextContent('Narrador não medido')
    expect(screen.getByTestId('ficha-video')).toHaveTextContent('Narrador não medido')
  })

  it('sem_fichas_nao_renderiza_nada', () => {
    const { container } = render(<FichaReferencia referencia={ref_ficha(null, [video_ficha(null)])} />)
    expect(container.textContent).toBe('')
    expect(screen.queryByTestId('ficha-canal')).toBeNull()
    expect(screen.queryByTestId('ficha-video')).toBeNull()
  })
})
