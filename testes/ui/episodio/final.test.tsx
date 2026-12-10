// frontend-react · 6.9 · Episódio, parte 3: FinalEpisodio (o player e a linha do tempo ficam em estudio_linha_do_tempo.test.tsx).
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

  it('mostra o volume medido do final', async () => {
    const dados = JSON.parse(JSON.stringify(montagem))
    dados.episodios[1].final.lufs = -14.1
    await montar_final(dados)
    expect(screen.getByTestId('final-lufs')).toHaveTextContent('-14,1 LUFS')
    expect(screen.getByTestId('final-episodio-video').querySelector('video')).not.toBeNull()
  })

  it('recusa por linha do tempo desatualizada oferece "Remontar linha do tempo"', async () => {
    const erro = new api.ErroApi('A linha do tempo está desatualizada.')
    erro.problemas = [{ campo: 'linha_do_tempo', mensagem: 'linha do tempo desatualizada' }]
    api.exportar_mp4.mockRejectedValue(erro)
    const on_remontar = vi.fn()
    api.obter_montagem.mockResolvedValue(montagem)
    render(<FinalEpisodio projeto_id="p1" episodio={episodio as never} multi on_remontar={on_remontar} />)
    await act(async () => {})
    await userEvent.click(screen.getByTestId('btn-exportar-episodio'))
    await userEvent.click(await screen.findByRole('button', { name: 'Remontar linha do tempo' }))
    expect(on_remontar).toHaveBeenCalledTimes(1)
  })

  it('caso combinado (desatualizada + arquivo faltando) também oferece "Remontar linha do tempo"', async () => {
    const erro = new api.ErroApi('Não dá para exportar.')
    erro.problemas = [{ campo: 'linha_do_tempo', mensagem: 'está desatualizada' }, { campo: 'cena_4', mensagem: 'sem video.mp4' }]
    api.exportar_mp4.mockRejectedValue(erro)
    api.obter_montagem.mockResolvedValue(montagem)
    render(<FinalEpisodio projeto_id="p1" episodio={episodio as never} multi on_remontar={vi.fn()} />)
    await act(async () => {})
    await userEvent.click(screen.getByTestId('btn-exportar-episodio'))
    expect(await screen.findByRole('button', { name: 'Remontar linha do tempo' })).toBeInTheDocument()
  })

  it('recusa por arquivo faltando não oferece "Remontar"', async () => {
    const erro = new api.ErroApi('Há cenas sem vídeo')
    erro.problemas = [{ campo: 'cena_4', mensagem: 'sem video.mp4' }]
    api.exportar_mp4.mockRejectedValue(erro)
    render(<FinalEpisodio projeto_id="p1" episodio={episodio as never} multi on_remontar={vi.fn()} />)
    await act(async () => {})
    await userEvent.click(screen.getByTestId('btn-exportar-episodio'))
    await screen.findByTestId('problemas-export')
    expect(screen.queryByRole('button', { name: 'Remontar linha do tempo' })).toBeNull()
  })
})
