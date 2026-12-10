// narracao-primeiro · 7.3 · Estúdio: player, trilhas Narração/Cenas/Legenda, navegação e agulha.
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Player falso: expõe o controle que o Estúdio usa (seekTo, toggle, eventos) sem montar o Remotion.
const ctl = vi.hoisted(() => {
  const ouvintes: Record<string, (e: { detail: { frame: number } }) => void> = {}
  return {
    ouvintes,
    seekTo: vi.fn(), toggle: vi.fn(), play: vi.fn(), pause: vi.fn(),
    getCurrentFrame: vi.fn(() => 0),
    addEventListener: vi.fn((nome: string, fn: (e: { detail: { frame: number } }) => void) => { ouvintes[nome] = fn }),
    removeEventListener: vi.fn((nome: string) => { delete ouvintes[nome] }),
  }
})
vi.mock('@remotion/player', async () => {
  const React = await import('react')
  const Player = React.forwardRef<unknown, { inputProps: { urls: Record<string, string> } }>((props, ref) => {
    React.useImperativeHandle(ref, () => ctl, [])
    return <div data-testid="player-fake" data-urls={JSON.stringify(props.inputProps.urls)} />
  })
  return { Player }
})
vi.mock('@/api', () => ({ url_midia: (id: string, c: string, v?: unknown) => `/m/${id}/${c}${v == null ? '' : `?v=${v}`}` }))

import { LinhaDoTempoEstudio } from '@/componentes/episodio/estudio/linha_do_tempo_estudio'
import { PlayerEstudio } from '@/componentes/episodio/estudio/player_estudio'
import { use_player_estudio } from '@/componentes/episodio/estudio/use_player_estudio'
import type { LinhaDoTempo } from '@compartilhado/contratos/linha_do_tempo'

const estilo = { fonte: 'Inter', cor_texto: '#fff', cor_destaque: '#f5b700', posicao: 'baixo' as const, max_palavras: 4 }
const linha: LinhaDoTempo = {
  versao: 1, fps: 30, largura: 1920, altura: 1080, duracao_s: 8, estilo_legenda: estilo,
  trilhas: [
    { id: 'n', tipo: 'narracao', itens: [
      { id: 'n1', cena_id: 'c1', inicio_s: 0, fim_s: 2.4, arquivo: 'cena_1/audio.wav', volume: 1 },
      { id: 'n3', cena_id: 'c3', inicio_s: 5, fim_s: 8, arquivo: 'cena_3/audio.wav', volume: 1 },
    ] },
    { id: 'c', tipo: 'cenas', itens: [
      { id: 'i1', cena_id: 'c1', inicio_s: 0, fim_s: 2.4, visual: { tipo: 'imagem', arquivo: 'cena_1/imagem.png', movimento: 'zoom_in' } },
      { id: 'i2', cena_id: 'c2', inicio_s: 2.4, fim_s: 5, visual: { tipo: 'espera', numero: 2 } },
      { id: 'i3', cena_id: 'c3', inicio_s: 5, fim_s: 8, visual: { tipo: 'video', arquivo: 'cena_3/video.mp4', congelar_final: false } },
    ] },
    { id: 'l', tipo: 'legenda', itens: [
      { id: 'l1', cena_id: 'c1', inicio_s: 0, fim_s: 2.4, palavras: [{ texto: 'Olá', inicio_s: 0, fim_s: 1 }] },
    ] },
  ],
}
const cenas = [1, 2, 3].map((ordem) => ({ id: `c${ordem}`, ordem })) as never

function Harness({ selecionada = null as string | null, on_selecionar = vi.fn() }) {
  const p = use_player_estudio(linha)
  return (
    <div>
      <PlayerEstudio projeto_id="p1" linha_do_tempo={linha} versao={7} p={p} />
      <LinhaDoTempoEstudio
        linha_do_tempo={linha} cenas={cenas} tempo_s={p.tempo_s} cena_atual_id={p.cena_atual?.cena_id ?? null}
        selecionada_id={selecionada}
        on_selecionar={(item) => { on_selecionar(item.cena_id); p.ir_para(item.inicio_s) }} on_buscar={p.ir_para}
      />
    </div>
  )
}
const emitir = (frame: number) => act(() => ctl.ouvintes.frameupdate({ detail: { frame } }))

beforeEach(() => {
  vi.clearAllMocks()
  for (const k of Object.keys(ctl.ouvintes)) delete ctl.ouvintes[k]
})

describe('trilhas do Estúdio', () => {
  it('mostra Narração, Cenas e Legenda, com 3 blocos de cena de largura proporcional à duração', () => {
    render(<Harness />)
    for (const t of ['narracao', 'cenas', 'legenda']) expect(screen.getByTestId(`trilha-${t}`)).toBeInTheDocument()
    expect(screen.getByText('Narração')).toBeInTheDocument()
    expect(screen.getByText('Cenas')).toBeInTheDocument()
    expect(screen.getByText('Legenda')).toBeInTheDocument()
    expect(screen.getAllByTestId(/^bloco-cena-\d+$/)).toHaveLength(3)
    expect(screen.getByTestId('bloco-cena-1').style.width).toBe('30%')
    expect(screen.getByTestId('bloco-cena-2').style.width).toBe('32.5%')
    expect(screen.getByTestId('bloco-cena-3').style.width).toBe('37.5%')
    expect(screen.getByTestId('bloco-cena-2').style.left).toBe('30%')
  })

  it('passa ao player as URLs da mídia servidas pela API', () => {
    render(<Harness />)
    const urls = JSON.parse(screen.getByTestId('player-fake').getAttribute('data-urls')!)
    expect(urls['cena_1/audio.wav']).toBe('/m/p1/cena_1/audio.wav?v=7')
    expect(urls['cena_3/video.mp4']).toBe('/m/p1/cena_3/video.mp4?v=7')
  })
})

describe('navegação pela linha do tempo', () => {
  it('clicar no bloco da cena 2 leva o player a 2,4 s e seleciona a cena', async () => {
    const on_selecionar = vi.fn()
    render(<Harness on_selecionar={on_selecionar} />)
    await userEvent.click(screen.getByTestId('bloco-cena-2'))
    expect(ctl.seekTo).toHaveBeenCalledWith(72)
    expect(on_selecionar).toHaveBeenCalledWith('c2')
  })

  it('a agulha acompanha o quadro e a cena atual é destacada', () => {
    render(<Harness />)
    expect(screen.getByTestId('posicao-cena')).toHaveTextContent('Cena 1 de 3')
    emitir(90)
    expect(screen.getByTestId('agulha').style.left).toBe('37.5%')
    expect(screen.getByTestId('posicao-cena')).toHaveTextContent('Cena 2 de 3')
    expect(screen.getByTestId('bloco-cena-2')).toHaveAttribute('data-atual', 'true')
    expect(screen.getByTestId('bloco-cena-1')).not.toHaveAttribute('data-atual', 'true')
    emitir(160)
    expect(screen.getByTestId('posicao-cena')).toHaveTextContent('Cena 3 de 3')
  })

  it('clicar na trilha fora dos blocos busca o tempo clicado', () => {
    render(<Harness />)
    const area = screen.getByTestId('area-trilha-legenda')
    vi.spyOn(area, 'getBoundingClientRect').mockReturnValue({ left: 100, width: 800 } as DOMRect)
    fireEvent.click(area, { clientX: 500 })
    expect(ctl.seekTo).toHaveBeenCalledWith(120)
  })
})

describe('controles do player', () => {
  it('play e pausa seguem os eventos do player; anterior e seguinte pulam de cena', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Tocar' }))
    expect(ctl.toggle).toHaveBeenCalled()
    act(() => ctl.ouvintes.play({ detail: { frame: 0 } }))
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeInTheDocument()
    emitir(90)
    await userEvent.click(screen.getByRole('button', { name: 'Cena seguinte' }))
    expect(ctl.seekTo).toHaveBeenLastCalledWith(150)
    await userEvent.click(screen.getByRole('button', { name: 'Cena anterior' }))
    expect(ctl.seekTo).toHaveBeenLastCalledWith(72)
  })
})
