// kits-e-motores · 4.1 · Tela Modelos por kit (D9): um card por kit, Instalar/Completar/Remover,
// lista de arquivos recolhida e progresso do download pelo evento `modelo_progresso`.
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EventSourceFalso } from '../../apoio/event_source_falso'

const GB = 1024 ** 3
const api = vi.hoisted(() => ({
  listar_kits: vi.fn(),
  instalar_kit: vi.fn(),
  remover_kit: vi.fn(),
  listar_jobs: vi.fn(),
  retomar_job: vi.fn(),
  cancelar_job: vi.fn(),
  descartar_job: vi.fn(),
  limpar_jobs_concluidos: vi.fn(),
  historico_jobs: vi.fn(),
}))
vi.mock('@/api', () => ({ ...api }))

import Modelos from '@/telas/modelos'
import { fechar_fonte, reiniciar_fila, useFilaStore } from '@/stores/fila'
import type { KitComEstado, ModeloProgresso } from '@compartilhado/contratos'

// `imagem` e `base` compartilham o VAE: remover `imagem` libera só o checkpoint (6,5 GB).
function kits(): KitComEstado[] {
  return [
    {
      id: 'imagem', nome: 'Imagem', descricao: 'Gera as imagens das cenas.', estado: 'instalado',
      tamanho_total: 7 * GB, faltam_bytes: 0, visuais: ['Realista'], nos: [],
      arquivos: [
        { id: 'sdxl', nome: 'SDXL Base', tamanho_bytes: 6.5 * GB, estado: 'instalado' },
        { id: 'vae', nome: 'VAE comum', tamanho_bytes: 0.5 * GB, estado: 'instalado' },
      ],
    },
    {
      id: 'video_ia', nome: 'Vídeo com IA', descricao: 'Movimento real nas cenas.', estado: 'ausente',
      tamanho_total: 29 * GB, faltam_bytes: 29 * GB, visuais: ['Cinema'], nos: [{ nome: 'ComfyUI-GGUF', estado: 'ausente' }],
      arquivos: [
        { id: 'wan_alto', nome: 'Wan alto ruído', tamanho_bytes: 14.5 * GB, estado: 'ausente' },
        { id: 'wan_baixo', nome: 'Wan baixo ruído', tamanho_bytes: 14.5 * GB, estado: 'ausente' },
      ],
    },
    {
      id: 'upscale', nome: 'Upscale', descricao: 'Aumenta a resolução.', estado: 'parcial',
      tamanho_total: 3 * GB, faltam_bytes: 2 * GB, visuais: [], nos: [],
      arquivos: [
        { id: 'up_a', nome: 'Upscaler A', tamanho_bytes: 1 * GB, estado: 'instalado' },
        { id: 'up_b', nome: 'Upscaler B', tamanho_bytes: 2 * GB, estado: 'ausente' },
      ],
    },
    {
      id: 'base', nome: 'Base', descricao: 'Arquivos comuns.', estado: 'instalado',
      tamanho_total: 0.5 * GB, faltam_bytes: 0, visuais: [], nos: [],
      arquivos: [{ id: 'vae', nome: 'VAE comum', tamanho_bytes: 0.5 * GB, estado: 'instalado' }],
    },
  ]
}

// Simula o evento SSE `modelo_progresso` gravando na store da fila.
function evento(p: ModeloProgresso): void {
  act(() => {
    useFilaStore.setState((s) => ({ progresso_modelos: { ...s.progresso_modelos, [p.id]: p } }))
  })
}
const card = (id: string) => screen.getByTestId(`kit-${id}`)

let erros: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.clearAllMocks()
  reiniciar_fila()
  erros = vi.spyOn(console, 'error').mockImplementation(() => {})
  api.listar_kits.mockResolvedValue(kits())
  api.instalar_kit.mockResolvedValue({ id: 'video_ia', estado: 'baixando' })
  api.remover_kit.mockImplementation(async () => ({
    kit: { ...kits()[0], estado: 'ausente', faltam_bytes: 6.5 * GB }, bytes_liberados: 6.5 * GB,
  }))
})
afterEach(() => {
  expect(erros).not.toHaveBeenCalled()
  erros.mockRestore()
  fechar_fonte()
  vi.unstubAllGlobals()
})

describe('tela Modelos · cards dos kits', () => {
  it('mostra o título e 4 cards; imagem com "Remover", vídeo com "Instalar" e o tamanho em GB', async () => {
    render(<Modelos />)
    expect(screen.getByRole('heading', { name: 'Modelos', level: 1 })).toBeInTheDocument()
    await screen.findByTestId('kit-imagem')
    expect(screen.getAllByTestId(/^kit-[a-z_]+$/)).toHaveLength(4)
    expect(within(card('imagem')).getByRole('button', { name: /Remover/ })).toBeInTheDocument()
    expect(within(card('imagem')).queryByRole('button', { name: /Instalar/ })).toBeNull()
    expect(within(card('video_ia')).getByRole('button', { name: /Instalar · 29,0 GB/ })).toBeInTheDocument()
    expect(within(card('video_ia')).queryByRole('button', { name: /Remover/ })).toBeNull()
    expect(within(card('video_ia')).getByText(/Cinema/)).toBeInTheDocument()
    expect(within(card('imagem')).getByText(/7,0 GB/)).toBeInTheDocument()
  })

  it('kit parcial mostra "Completar" e o que falta', async () => {
    render(<Modelos />)
    await screen.findByTestId('kit-upscale')
    expect(within(card('upscale')).getByRole('button', { name: /Completar · 2,0 GB/ })).toBeInTheDocument()
    expect(within(card('upscale')).getByText(/Faltam 2,0 GB/)).toBeInTheDocument()
    expect(within(card('upscale')).getByRole('button', { name: /Remover/ })).toBeInTheDocument()
  })

  it('a lista de arquivos fica recolhida e abre ao clicar', async () => {
    const user = userEvent.setup()
    render(<Modelos />)
    await screen.findByTestId('kit-video_ia')
    expect(within(card('video_ia')).queryByText('Wan alto ruído')).toBeNull()
    await user.click(within(card('video_ia')).getByTestId('kit-arquivos-gatilho'))
    expect(within(card('video_ia')).getByText('Wan alto ruído')).toBeInTheDocument()
    expect(within(card('video_ia')).getByTestId('modelo-wan_baixo')).toHaveTextContent('14.5 GB')
  })

  it('Remover pede confirmação citando os GB liberados; cancelar não chama a API', async () => {
    const user = userEvent.setup()
    render(<Modelos />)
    await screen.findByTestId('kit-imagem')
    await user.click(within(card('imagem')).getByRole('button', { name: /Remover/ }))
    const dialogo = await screen.findByTestId('kit-dialogo-remover')
    expect(dialogo).toHaveTextContent('6,5 GB')
    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    expect(api.remover_kit).not.toHaveBeenCalled()
  })

  it('Remover confirmado chama remover_kit e o card volta a oferecer "Instalar"', async () => {
    const user = userEvent.setup()
    render(<Modelos />)
    await screen.findByTestId('kit-imagem')
    await user.click(within(card('imagem')).getByRole('button', { name: /Remover/ }))
    await user.click(await screen.findByTestId('kit-confirmar-remover'))
    expect(api.remover_kit).toHaveBeenCalledWith('imagem')
    await waitFor(() => expect(within(card('imagem')).getByRole('button', { name: /Instalar · 6,5 GB/ })).toBeInTheDocument())
  })

  it('Instalar chama instalar_kit e o card mostra a barra com os eventos do arquivo', async () => {
    const user = userEvent.setup()
    render(<Modelos />)
    await screen.findByTestId('kit-video_ia')
    await user.click(within(card('video_ia')).getByRole('button', { name: /Instalar/ }))
    expect(api.instalar_kit).toHaveBeenCalledWith('video_ia')
    evento({ id: 'wan_alto', fase: 'baixando', bytes: 45, total: 100 })
    const barra = await within(card('video_ia')).findByTestId('kit-progresso')
    expect(within(barra).getByTestId('kit-percentual')).toHaveTextContent('45%')
    expect(barra).toHaveTextContent('Wan alto ruído')
    expect(within(card('video_ia')).queryByRole('button', { name: /Instalar/ })).toBeNull()
  })

  it('erro do pedido de instalação aparece no card', async () => {
    const user = userEvent.setup()
    api.instalar_kit.mockRejectedValue(new Error('Espaço em disco insuficiente para o kit Vídeo com IA: faltam 3,0 GB.'))
    render(<Modelos />)
    await screen.findByTestId('kit-video_ia')
    await user.click(within(card('video_ia')).getByRole('button', { name: /Instalar/ }))
    expect(await within(card('video_ia')).findByTestId('kit-erro')).toHaveTextContent('Espaço em disco insuficiente')
  })

  it('lista com falha mostra o erro', async () => {
    api.listar_kits.mockRejectedValue(new Error('x'))
    render(<Modelos />)
    expect(await screen.findByTestId('kits-erro')).toHaveTextContent('Não foi possível carregar os kits de modelos.')
  })
})

describe('fila · progresso de modelos', () => {
  it('modelo_progresso atualiza fase, bytes e total por id', () => {
    EventSourceFalso.reiniciar()
    vi.stubGlobal('EventSource', EventSourceFalso)
    useFilaStore.getState().conectar()
    const fonte = EventSourceFalso.instancias[0]
    fonte.emitir('modelo_progresso', { id: 'sdxl', fase: 'baixando', bytes: 10, total: 100 })
    expect(useFilaStore.getState().progresso_modelos.sdxl).toMatchObject({ fase: 'baixando', bytes: 10, total: 100 })
    fonte.emitir('modelo_progresso', { id: 'sdxl', fase: 'erro', erro: 'falhou', sugestao: 'tente de novo' })
    expect(useFilaStore.getState().progresso_modelos.sdxl).toMatchObject({ fase: 'erro', erro: 'falhou', sugestao: 'tente de novo' })
  })

  it('listar_kits, instalar_kit e remover_kit usam API_BASE', async () => {
    const real = await vi.importActual<typeof import('@/api')>('@/api')
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true, status: 200, statusText: '',
      json: async () => (url.endsWith('/api/kits') ? { kits: [{ id: 'imagem' }] } : { id: 'imagem', estado: 'baixando' }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    const BASE = 'http://127.0.0.1:8787'
    expect(await real.listar_kits()).toEqual([{ id: 'imagem' }])
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}/api/kits`)
    expect(await real.instalar_kit('imagem')).toEqual({ id: 'imagem', estado: 'baixando' })
    expect(fetchMock.mock.calls[1][0]).toBe(`${BASE}/api/kits/imagem/instalar`)
    expect((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].method).toBe('POST')
    await real.remover_kit('imagem')
    expect(fetchMock.mock.calls[2][0]).toBe(`${BASE}/api/kits/imagem/remover`)
    expect((fetchMock.mock.calls[2] as unknown as [string, RequestInit])[1].method).toBe('POST')
  })
})
