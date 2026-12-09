// frontend-react · 6.9 · Episódio, parte 3: FinalEpisodio, PlayerEpisodio e MontagemTimeline.
// Reproduz testes/ui/final_episodio.test.ts, player_episodio.test.ts e montagem_timeline.test.ts.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  ErroApi: class extends Error {
    sugestao?: string
    problemas?: { campo: string; mensagem: string }[]
  },
  exportar_mp4: vi.fn(),
  obter_montagem: vi.fn(),
  obter_previa_episodio: vi.fn(),
  cancelar_job: vi.fn(),
  listar_jobs: vi.fn(),
  retomar_job: vi.fn(),
  descartar_job: vi.fn(),
  limpar_jobs_concluidos: vi.fn(),
  historico_jobs: vi.fn(),
  url_api_midia: (c: string) => (window.gangoy?.token ? `${c}${c.includes('?') ? '&' : '?'}t=${window.gangoy.token}` : c),
  url_midia: (id: string, caminho: string, v?: number | string | null) => `/api/midia/${id}/${caminho}${v == null ? '' : `?v=${v}`}`,
}))
vi.mock('@/api', () => api)

import { FinalEpisodio } from '@/componentes/episodio/final_episodio'
import { MontagemTimeline } from '@/componentes/episodio/montagem_timeline'
import { PlayerEpisodio } from '@/componentes/episodio/player_episodio'
import { reiniciar_fila, useFilaStore } from '@/stores/fila'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'

const sem_arquivos = { legenda_srt: null, legenda_vtt: null, audio: null }
const cena = (ordem: number, video = true) => ({ ordem, video, duracao_s: 4, audio: true, audio_exigido: true, miniatura: null })
const montagem = {
  cenas: [cena(1), cena(2), cena(3), cena(4, false), cena(5)],
  final: { presente: false, caminho: 'C:/saida/video_final.mp4', url: null, duracao_s: null, tamanho_bytes: null, criado_em: null, desatualizado: false, arquivos: sem_arquivos },
  episodios: [
    { numero: 1, titulo: 'Começo', cenas: 3, duracao_s: 12, final: { url: null, existe: false, desatualizado: false, arquivos: sem_arquivos } },
    {
      numero: 2, titulo: 'Fim', cenas: 2, duracao_s: 8,
      final: {
        url: '/api/midia/p1/video_final_ep2.mp4', existe: true, desatualizado: true,
        arquivos: {
          legenda_srt: '/api/midia/p1/video_final_ep2.srt',
          legenda_vtt: '/api/midia/p1/video_final_ep2.vtt',
          audio: '/api/midia/p1/video_final_ep2.m4a',
        },
      },
    },
  ],
}
const episodio = {
  numero: 2, titulo: 'Fim', resumo: '', cenas: 2, duracao_s: 8, estado: 'pronto', momentos: [], concluido: false, memoria: null,
  final: { existe: true, desatualizado: true },
}

let erros: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  reiniciar_fila()
  reiniciar_projeto_atual()
  vi.clearAllMocks()
  erros = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  expect(erros).not.toHaveBeenCalled()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

// Fumaça: nenhum atributo vaza como texto.
function sem_vazamento(c: HTMLElement) {
  expect(c.textContent).not.toMatch(/title=|data-testid=/)
}

async function montar_final(dados: object = montagem, multi = true, on_exportado = vi.fn()) {
  api.obter_montagem.mockResolvedValue(dados)
  const r = render(<FinalEpisodio projeto_id="p1" episodio={episodio as never} multi={multi} on_exportado={on_exportado} />)
  await waitFor(() => expect(api.obter_montagem).toHaveBeenCalled())
  await act(async () => {})
  return { ...r, on_exportado }
}

describe('Vídeo final do episódio', () => {
  it('Exportar com falta: lista a cena 4 e o que falta', async () => {
    const erro = new api.ErroApi('Há cenas sem vídeo')
    erro.problemas = [{ campo: 'cena_4', mensagem: 'sem video.mp4' }]
    api.exportar_mp4.mockRejectedValue(erro)
    const { container } = await montar_final()
    await userEvent.click(screen.getByTestId('btn-exportar-episodio'))
    expect(api.exportar_mp4).toHaveBeenCalledWith('p1', 2)
    expect(await screen.findByTestId('problemas-export')).toHaveTextContent('Cena 4 — sem video.mp4')
    expect(screen.getByTestId('alerta-erro-export')).toHaveTextContent('Há cenas sem vídeo')
    sem_vazamento(container)
  })

  it('mostra o progresso do job do episódio e chama on_exportado ao concluir', async () => {
    const { on_exportado } = await montar_final()
    const job = {
      id: 'j2', nome: 'exportar', gpu: null, prioridade: 'batch', status: 'executando', mensagem: null, sugestao: null,
      referencia: 'export:p1:ep_2', progresso: 40, etapa: 'Juntando clipes', cancelado_em: null, criado_em: 1,
    }
    act(() => useFilaStore.setState({ jobs: [job as never] }))
    expect(await screen.findByTestId('progresso-job')).toBeInTheDocument()
    expect(screen.getByTestId('btn-exportar-episodio')).toBeDisabled()
    act(() => useFilaStore.setState({ jobs: [{ ...job, status: 'concluido', progresso: 100 } as never] }))
    await waitFor(() => expect(on_exportado).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('progresso-job')).toBeNull()
  })

  it('mostra o player com preload none e o aviso de desatualizado', async () => {
    const { container } = await montar_final()
    const v = container.querySelector('video')!
    expect(v.getAttribute('src')).toContain('video_final_ep2.mp4')
    expect(v.getAttribute('preload')).toBe('none')
    expect(screen.getByTestId('aviso-desatualizado')).toBeInTheDocument()
  })

  it('mostra os três arquivos ao lado', async () => {
    await montar_final()
    expect(screen.getByTestId('arquivo-srt')).toHaveAttribute('href', '/api/midia/p1/video_final_ep2.srt')
    expect(screen.getByTestId('arquivo-vtt')).toHaveAttribute('href', '/api/midia/p1/video_final_ep2.vtt')
    expect(screen.getByTestId('arquivo-audio')).toHaveAttribute('href', '/api/midia/p1/video_final_ep2.m4a')
  })

  it('linha do tempo só com as cenas do episódio, a sem clipe marcada', async () => {
    await montar_final()
    expect(screen.queryByTestId('clipe-1')).toBeNull()
    expect(within(screen.getByTestId('clipe-4')).getByTestId('clipe-faltante')).toBeInTheDocument()
    expect(within(screen.getByTestId('clipe-5')).queryByTestId('clipe-faltante')).toBeNull()
  })

  it('Rui sem voz: Exportar episódio desativado com o motivo', async () => {
    const { container } = await montar_final()
    act(() =>
      useProjetoAtualStore.setState({
        projeto: { id: 'p1', modo_voz: 'personagens' } as never,
        personagens: [{ id: 'r', nome: 'Rui', voz: '' }] as never,
      }),
    )
    expect(screen.getByTestId('btn-exportar-episodio')).toBeDisabled()
    expect(container.innerHTML).toContain('title="Falta voz para: Rui"')
    expect(screen.getByTitle('Falta voz para: Rui')).toBeInTheDocument()
  })
})

describe('Player do episódio', () => {
  const previa = (ordem: number, extra: Record<string, unknown> = {}) => ({
    ordem,
    duracao_s: 2,
    video_url: null,
    imagem_url: `http://x/img${ordem}.png`,
    audio_url: `http://x/a${ordem}.wav`,
    legendas: [{ inicio: 0, fim: 5, texto: `Fala ${ordem}` }],
    ...extra,
  })
  const Midia = (globalThis as unknown as { HTMLMediaElement: { prototype: object } }).HTMLMediaElement
  const espiar_play = (impl: () => Promise<void> = () => Promise.resolve()) =>
    vi.spyOn(Midia.prototype as { play: () => Promise<void> }, 'play').mockImplementation(impl)
  const montar_player = async (on_fechar = vi.fn()) => {
    const r = render(<PlayerEpisodio projeto_id="p1" n={1} on_fechar={on_fechar} />)
    await act(async () => {})
    return { ...r, on_fechar }
  }

  beforeEach(() => {
    vi.spyOn(Midia.prototype as { pause: () => void }, 'pause').mockImplementation(() => {})
  })

  it('Sequência com cena faltando: 1 → "Cena 2 ainda não gerada" → 3', async () => {
    vi.useFakeTimers()
    espiar_play()
    api.obter_previa_episodio.mockResolvedValue({
      cenas: [previa(1), previa(2, { imagem_url: null, audio_url: null, legendas: [] }), previa(3)],
    })
    await montar_player()
    expect(api.obter_previa_episodio).toHaveBeenCalledWith('p1', 1)
    expect(screen.getByText('Cena 1 de 3')).toBeInTheDocument()
    fireEvent.ended(screen.getByTestId('player-audio'))
    expect(screen.getByText('Cena 2 ainda não gerada')).toBeInTheDocument()
    await act(async () => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByText('Cena 3 de 3')).toBeInTheDocument()
  })

  it('ao abrir, já toca a voz da cena 1 (o áudio existe quando o play é chamado)', async () => {
    const tocados: string[] = []
    vi.spyOn(Midia.prototype as { play: () => Promise<void> }, 'play').mockImplementation(function (this: { getAttribute(n: string): string | null }) {
      tocados.push(this.getAttribute('src') ?? '')
      return Promise.resolve()
    })
    api.obter_previa_episodio.mockResolvedValue({ cenas: [previa(1), previa(2)] })
    await montar_player()
    expect(tocados).toContain('http://x/a1.wav')
  })

  it('play recusado pelo navegador: o botão volta a "Tocar"', async () => {
    espiar_play(() => Promise.reject(new Error('NotAllowedError')))
    api.obter_previa_episodio.mockResolvedValue({ cenas: [previa(1), previa(2)] })
    await montar_player()
    expect(await screen.findByRole('button', { name: 'Tocar' })).toBeInTheDocument()
  })

  it('botões seguinte e anterior; fechar chama on_fechar; legenda e limpeza do timer', async () => {
    espiar_play()
    api.obter_previa_episodio.mockResolvedValue({ cenas: [previa(1), previa(2)] })
    const { on_fechar, container } = await montar_player()
    expect(screen.getByTestId('player-legenda')).toHaveTextContent('Fala 1')
    await userEvent.click(screen.getByTestId('player-seguinte'))
    expect(screen.getByText('Cena 2 de 2')).toBeInTheDocument()
    await userEvent.click(screen.getByTestId('player-anterior'))
    expect(screen.getByText('Cena 1 de 2')).toBeInTheDocument()
    await userEvent.click(screen.getByTestId('player-fechar'))
    expect(on_fechar).toHaveBeenCalled()
    sem_vazamento(container)
  })

  it('falha ao carregar mostra o erro; sem cenas mostra o vazio', async () => {
    api.obter_previa_episodio.mockRejectedValue(new Error('Sem prévia'))
    const a = await montar_player()
    expect(screen.getByTestId('player-erro')).toHaveTextContent('Sem prévia')
    a.unmount()
    api.obter_previa_episodio.mockResolvedValue({ cenas: [] })
    await montar_player()
    expect(screen.getByTestId('player-vazio')).toHaveTextContent('Episódio sem cenas.')
  })

  it('ao desmontar, o timer da cena sem mídia é cancelado', async () => {
    vi.useFakeTimers()
    espiar_play()
    api.obter_previa_episodio.mockResolvedValue({
      cenas: [previa(1, { imagem_url: null, audio_url: null }), previa(2)],
    })
    const { unmount } = await montar_player()
    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('MontagemTimeline', () => {
  const cenas = [
    { ordem: 1, video: true, duracao_s: 4, audio: true, audio_exigido: true, miniatura: '/api/midia/p1/cena_1/imagem.png' },
    { ordem: 2, video: true, duracao_s: 5.25, audio: false, audio_exigido: true, miniatura: null },
    { ordem: 3, video: false, duracao_s: null, audio: true, audio_exigido: true, miniatura: null },
  ]

  it('timeline_em_ordem_com_duracao', () => {
    render(<MontagemTimeline cenas={cenas} />)
    const itens = screen.getAllByRole('listitem')
    expect(itens).toHaveLength(3)
    expect(itens[0]).toHaveTextContent('Cena 1')
    expect(itens[0]).toHaveTextContent('4,0 s')
    expect(itens[1]).toHaveTextContent('Cena 2')
    expect(itens[1]).toHaveTextContent('5,3 s')
    expect(itens[2]).toHaveTextContent('Cena 3')
  })

  it('indicador_audio_ausente_na_cena_2', () => {
    render(<MontagemTimeline cenas={cenas} />)
    expect(within(screen.getByTestId('clipe-1')).getByTestId('audio-ok')).toBeInTheDocument()
    expect(within(screen.getByTestId('clipe-2')).getByTestId('audio-ausente')).toBeInTheDocument()
    expect(within(screen.getByTestId('clipe-2')).queryByTestId('audio-ok')).toBeNull()
  })

  it('cena_sem_clipe_marcada_faltante', () => {
    render(<MontagemTimeline cenas={cenas} />)
    expect(within(screen.getByTestId('clipe-3')).getByTestId('clipe-faltante')).toBeInTheDocument()
    expect(screen.getByTestId('clipe-3')).toHaveTextContent('Sem clipe')
    expect(within(screen.getByTestId('clipe-1')).queryByTestId('clipe-faltante')).toBeNull()
  })

  it('aria_label_no_indicador', () => {
    render(<MontagemTimeline cenas={cenas} />)
    expect(within(screen.getByTestId('clipe-1')).getByTestId('audio-ok')).toHaveAttribute('aria-label', 'Cena 1 com áudio')
    expect(within(screen.getByTestId('clipe-2')).getByTestId('audio-ausente')).toHaveAttribute('aria-label', 'Cena 2 sem áudio')
  })

  describe('Grupos na linha do tempo', () => {
    const cinco = [1, 2, 3, 4, 5].map((ordem) => ({ ordem, video: true, duracao_s: 4, audio: true, audio_exigido: true, miniatura: null }))
    const ep = (numero: number, titulo: string, n: number) => ({
      numero, titulo, cenas: n, duracao_s: n * 4, final: { url: '', existe: false, desatualizado: false },
    })

    it('com dois episódios mostra um grupo por episódio, em ordem, com cabeçalho', () => {
      render(<MontagemTimeline cenas={cinco} episodios={[ep(1, 'Começo', 3), ep(2, 'Fim', 2)] as never} />)
      const grupos = screen.getAllByTestId('grupo-timeline')
      expect(grupos).toHaveLength(2)
      const cab = screen.getAllByTestId('cabecalho-timeline')
      expect(cab[0]).toHaveTextContent(/^Episódio 1 · Começo$/)
      expect(cab[1]).toHaveTextContent(/^Episódio 2 · Fim$/)
      expect(within(grupos[0]).getAllByRole('listitem')).toHaveLength(3)
      expect(within(grupos[1]).getAllByRole('listitem')).toHaveLength(2)
      expect(within(grupos[1]).getByTestId('clipe-4')).toBeInTheDocument()
    })

    it('com um episódio só não tem cabeçalho e lista como antes', () => {
      render(<MontagemTimeline cenas={cinco} episodios={[ep(1, 'Único', 5)] as never} />)
      expect(screen.queryByTestId('cabecalho-timeline')).toBeNull()
      expect(screen.queryByTestId('grupo-timeline')).toBeNull()
      expect(screen.getAllByRole('listitem')).toHaveLength(5)
    })
  })

  it('a miniatura leva o token de sessão na query (img não manda header)', () => {
    ;(window as unknown as { gangoy?: { token?: string } }).gangoy = { token: 'tok123' }
    try {
      const { container } = render(<MontagemTimeline cenas={cenas} />)
      const src = container.querySelector('img')?.getAttribute('src') ?? ''
      expect(src).toContain('/api/midia/p1/cena_1/imagem.png')
      expect(src).toContain('t=tok123')
      sem_vazamento(container)
    } finally {
      delete (window as unknown as { gangoy?: unknown }).gangoy
    }
  })
})
