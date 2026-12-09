// frontend-react · 4.6 · Modelos: porte de secao_modelos, fila_modelos, seletor_resolucao_ltx e pacote_movimento.
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EventSourceFalso } from '../../apoio/event_source_falso'

const GB = 1024 ** 3
const api = vi.hoisted(() => ({
  listar_modelos: vi.fn(),
  instalar_modelo: vi.fn(),
  listar_pacotes_movimento: vi.fn(),
  instalar_pacote_movimento: vi.fn(),
  obter_resolucao_ltx: vi.fn(),
  definir_resolucao_ltx: vi.fn(),
  listar_jobs: vi.fn(),
  retomar_job: vi.fn(),
  cancelar_job: vi.fn(),
  descartar_job: vi.fn(),
  limpar_jobs_concluidos: vi.fn(),
  historico_jobs: vi.fn(),
}))
vi.mock('@/api', () => ({ ...api }))

import Modelos from '@/telas/modelos'
import { PacoteMovimento } from '@/componentes/modelos/pacote_movimento'
import { SecaoModelos } from '@/componentes/modelos/secao_modelos'
import { SeletorResolucaoLtx } from '@/componentes/modelos/seletor_resolucao_ltx'
import { fechar_fonte, reiniciar_fila, useFilaStore } from '@/stores/fila'
import type { ModeloProgresso } from '@compartilhado/contratos'

const sdxl = {
  id: 'sdxl_base_1_0',
  nome: 'Stable Diffusion XL Base 1.0',
  tipo: 'checkpoint',
  arquivo: 'sd_xl_base_1.0.safetensors',
  tamanho_bytes: 6938078334,
  url: 'https://exemplo.test/sdxl.safetensors',
  estado: 'ausente',
}
const lora_a = {
  id: 'lora_a', nome: 'Estilo A', tipo: 'lora', arquivo: 'a.safetensors', tamanho_bytes: 1048576,
  url: 'https://x.test/a', descricao: 'Traço de aquarela.', licenca: 'apache-2.0', gatilho: 'aquarela_xyz', estado: 'ausente',
}

function pacote_ltx() {
  return {
    id: 'ltx', nome: 'LTX-Video', estado: 'ausente', tamanho_bytes: 11.5 * GB, faltam_bytes: 11.5 * GB, vram_min_gb: 6,
    arquivos: [
      { id: 'ltx_distilled_0_9_6', nome: 'LTX-Video 2B 0.9.6 distilled', tamanho_bytes: 6 * GB, estado: 'ausente' },
      { id: 'ltx_t5xxl_fp8', nome: 'T5-XXL fp8', tamanho_bytes: 5.5 * GB, estado: 'ausente' },
    ],
  }
}
const OPCOES = ['832x480', '960x544', '1216x704']

// Simula o evento SSE `modelo_progresso` gravando na store da fila.
function evento(p: ModeloProgresso): void {
  act(() => {
    useFilaStore.setState((s) => ({ progresso_modelos: { ...s.progresso_modelos, [p.id]: p } }))
  })
}
const grupo = (g: string) => screen.getByTestId(`grupo-${g}`)

let erros: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.clearAllMocks()
  reiniciar_fila()
  erros = vi.spyOn(console, 'error').mockImplementation(() => {})
  api.listar_modelos.mockResolvedValue([{ ...sdxl }])
  api.instalar_modelo.mockResolvedValue({ id: sdxl.id, estado: 'baixando' })
  api.listar_pacotes_movimento.mockResolvedValue([pacote_ltx()])
  api.instalar_pacote_movimento.mockResolvedValue({ id: 'ltx', estado: 'baixando' })
  api.obter_resolucao_ltx.mockResolvedValue({ resolucao_ltx: '960x544', opcoes: OPCOES })
  api.definir_resolucao_ltx.mockImplementation(async (v: string) => ({ resolucao_ltx: v, opcoes: OPCOES }))
})
afterEach(() => {
  expect(erros).not.toHaveBeenCalled()
  erros.mockRestore()
  fechar_fonte()
  vi.unstubAllGlobals()
})

describe('tela Modelos', () => {
  it('mostra o título e a seção, sem title= nem data-testid no texto', async () => {
    const { container } = render(<Modelos />)
    expect(screen.getByRole('heading', { name: 'Modelos', level: 1 })).toBeInTheDocument()
    await screen.findByText('Stable Diffusion XL Base 1.0')
    expect(screen.getByTestId('secao-modelos')).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/title=|data-testid=/)
  })
})

describe('seção Modelos', () => {
  it('lista o catálogo com chip "ausente", tamanho e botão Instalar', async () => {
    render(<SecaoModelos />)
    await screen.findByText('Stable Diffusion XL Base 1.0')
    expect(screen.getByText('6.5 GB')).toBeInTheDocument()
    const item = screen.getByTestId(`modelo-${sdxl.id}`)
    expect(within(item).getByTestId('chip-status')).toHaveTextContent('ausente')
    expect(screen.getByTestId('modelo-instalar')).toBeInTheDocument()
  })

  it('clique em Instalar chama a API; a barra mostra 45% e o concluido vira "instalado"', async () => {
    const usuario = userEvent.setup()
    render(<SecaoModelos />)
    await usuario.click(await screen.findByTestId('modelo-instalar'))
    expect(api.instalar_modelo).toHaveBeenCalledWith(sdxl.id)

    evento({ id: sdxl.id, fase: 'baixando', bytes: 45, total: 100 })
    expect(await screen.findByTestId('modelo-percentual')).toHaveTextContent('45%')

    evento({ id: sdxl.id, fase: 'concluido', bytes: 100, total: 100 })
    const item = screen.getByTestId(`modelo-${sdxl.id}`)
    await waitFor(() => expect(within(item).getByTestId('chip-status')).toHaveTextContent('instalado'))
    expect(screen.queryByTestId('modelo-instalar')).not.toBeInTheDocument()
  })

  it('no erro mostra a mensagem e a sugestão', async () => {
    render(<SecaoModelos />)
    await screen.findByText('Stable Diffusion XL Base 1.0')
    evento({ id: sdxl.id, fase: 'erro', erro: 'Falha ao instalar o modelo: rede caiu', sugestao: 'Verifique a rede e tente de novo.' })
    const alerta = await screen.findByTestId('modelo-erro')
    expect(alerta).toHaveTextContent('rede caiu')
    expect(alerta).toHaveTextContent('Verifique a rede')
    expect(screen.getByTestId('modelo-instalar')).toBeInTheDocument()
  })

  it('erro do pedido de instalação aparece no cartão', async () => {
    api.instalar_modelo.mockRejectedValue(new Error('API fora do ar'))
    const usuario = userEvent.setup()
    render(<SecaoModelos />)
    await usuario.click(await screen.findByTestId('modelo-instalar'))
    expect(await screen.findByTestId('modelo-erro')).toHaveTextContent('API fora do ar')
  })

  it('catálogo com falha mostra o erro', async () => {
    api.listar_modelos.mockRejectedValue(new Error('x'))
    render(<SecaoModelos />)
    expect(await screen.findByTestId('modelos-erro-catalogo')).toHaveTextContent('Não foi possível carregar o catálogo de modelos.')
  })

  it('grupos e descrição', async () => {
    api.listar_modelos.mockResolvedValue([
      { ...sdxl, descricao: 'Base de imagem.', licenca: 'openrail++' },
      { ...lora_a },
      { id: 'ltx_x', nome: 'LTX peso', tipo: 'diffusion_model', pacote: 'ltx', arquivo: 'l.safetensors', tamanho_bytes: 1048576, url: 'https://x.test/l', descricao: 'Peso de vídeo.', gatilho: null, estado: 'ausente' },
    ])
    render(<SecaoModelos />)
    await screen.findByTestId('grupo-imagem')
    expect(grupo('imagem')).toHaveTextContent('Checkpoints de imagem')
    expect(grupo('imagem')).toHaveTextContent('Stable Diffusion XL Base 1.0')
    expect(grupo('imagem')).toHaveTextContent('Base de imagem.')
    expect(grupo('imagem')).toHaveTextContent('Licença: openrail++')
    expect(grupo('estilos')).toHaveTextContent('Estilos')
    expect(grupo('estilos')).toHaveTextContent('Estilo A')
    expect(grupo('estilos')).toHaveTextContent('Licença: apache-2.0')
    expect(grupo('estilos')).toHaveTextContent('Palavra-gatilho: aquarela_xyz')
    expect(screen.queryByTestId('grupo-video')).not.toBeInTheDocument()
    expect(grupo('imagem')).not.toHaveTextContent('LTX peso')
  })

  it('agrupada sob o ComfyUI: título e explicação de checkpoint, estilo e pesos de movimento', async () => {
    api.listar_modelos.mockResolvedValue([{ ...sdxl }, { ...lora_a, estado: 'instalado' }])
    render(<SecaoModelos />)
    await screen.findByTestId('grupo-estilos')
    expect(within(screen.getByTestId('secao-modelos')).getByRole('heading', { level: 2 })).toHaveTextContent('ComfyUI: modelos e estilos')
    expect(screen.getByTestId('explicacao-imagem')).toHaveTextContent('visual base')
    expect(screen.getByTestId('explicacao-estilos')).toHaveTextContent('por cima do checkpoint')
    expect(screen.getByTestId('explicacao-movimento')).toHaveTextContent('vídeo')
    expect(within(grupo('imagem')).getByTestId('modelo-instalar')).toBeInTheDocument()
    expect(within(grupo('estilos')).getByTestId('chip-status')).toHaveTextContent('instalado')
    expect(grupo('estilos')).toHaveTextContent('Palavra-gatilho: aquarela_xyz')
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

  it('listar_modelos e instalar_modelo usam API_BASE', async () => {
    const real = await vi.importActual<typeof import('@/api')>('@/api')
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true, status: 200, statusText: '',
      json: async () => (url.endsWith('/catalogo') ? { modelos: [{ id: 'sdxl' }] } : { id: 'sdxl', estado: 'baixando' }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    const BASE = 'http://127.0.0.1:8787'
    expect(await real.listar_modelos()).toEqual([{ id: 'sdxl' }])
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}/api/modelos/catalogo`)
    expect(await real.instalar_modelo('sdxl')).toEqual({ id: 'sdxl', estado: 'baixando' })
    expect(fetchMock.mock.calls[1][0]).toBe(`${BASE}/api/modelos/sdxl/instalar`)
    expect((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].method).toBe('POST')
  })
})

describe('seletor_resolucao_ltx', () => {
  const props = { carregar: () => api.obter_resolucao_ltx(), gravar: (v: string) => api.definir_resolucao_ltx(v) }

  it('mostra as três opções com a atual marcada e grava ao trocar', async () => {
    const usuario = userEvent.setup()
    render(<SeletorResolucaoLtx {...props} />)
    await screen.findByText('832x480 (leve)')
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(3)
    expect(screen.getByText('Resolução do vídeo')).toBeInTheDocument()
    expect(screen.getByText('960x544 (padrão)')).toBeInTheDocument()
    expect(screen.getByText('1216x704 (melhor; exige mais VRAM)')).toBeInTheDocument()
    expect(radios[1]).toBeChecked()

    await usuario.click(radios[2])
    await waitFor(() => expect(api.definir_resolucao_ltx).toHaveBeenCalledWith('1216x704'))
    await waitFor(() => expect(screen.getAllByRole('radio')[2]).toBeChecked())
  })

  it('mostra o erro quando a gravação falha', async () => {
    api.definir_resolucao_ltx.mockRejectedValue(new Error('Resolução inválida.'))
    const usuario = userEvent.setup()
    render(<SeletorResolucaoLtx {...props} />)
    await screen.findByText('832x480 (leve)')
    await usuario.click(screen.getAllByRole('radio')[2])
    expect(await screen.findByTestId('resolucao-erro')).toHaveTextContent('Resolução inválida.')
  })

  it('erro de leitura mostra a mensagem', async () => {
    api.obter_resolucao_ltx.mockRejectedValue(new Error('x'))
    render(<SeletorResolucaoLtx {...props} />)
    expect(await screen.findByTestId('resolucao-erro')).toHaveTextContent('Não foi possível ler a resolução.')
  })
})

describe('resolução do LTX no cartão', () => {
  it('a seção Modelos mostra a resolução do LTX dentro do cartão do LTX-Video', async () => {
    render(<SecaoModelos />)
    const cartao = await screen.findByTestId('pacote-ltx')
    expect(await within(cartao).findByTestId('seletor-resolucao-ltx')).toBeInTheDocument()
    expect(await within(cartao).findByText('960x544 (padrão)')).toBeInTheDocument()
  })

  it('o cartão sem conteúdo extra não mostra a área extra', async () => {
    render(<PacoteMovimento pacote_id="ltx" />)
    await screen.findByTestId('pacote-ltx')
    expect(screen.queryByTestId('pacote-extra')).not.toBeInTheDocument()
  })
})

describe('pacote de movimento', () => {
  it('mostra nome, chip "ausente" e o botão com o tamanho que falta', async () => {
    render(<PacoteMovimento pacote_id="ltx" />)
    await screen.findByText('LTX-Video')
    expect(screen.getByTestId('chip-status')).toHaveTextContent('ausente')
    expect(screen.getByTestId('pacote-instalar')).toHaveTextContent('Instalar pesos (11.5 GB)')
  })

  it('clique chama a API; a barra avança e o chip vira "instalado" com o evento "instalado"', async () => {
    const usuario = userEvent.setup()
    const on_instalado = vi.fn()
    render(<PacoteMovimento pacote_id="ltx" on_instalado={on_instalado} />)
    await usuario.click(await screen.findByTestId('pacote-instalar'))
    expect(api.instalar_pacote_movimento).toHaveBeenCalledWith('ltx')
    await waitFor(() => expect(screen.getByTestId('chip-status')).toHaveTextContent('baixando'))

    evento({ id: 'ltx_distilled_0_9_6', fase: 'baixando', bytes: 30, total: 100 })
    expect(await screen.findByTestId('pacote-percentual-ltx_distilled_0_9_6')).toHaveTextContent('30%')
    evento({ id: 'ltx_distilled_0_9_6', fase: 'baixando', bytes: 60, total: 100 })
    await waitFor(() => expect(screen.getByTestId('pacote-percentual-ltx_distilled_0_9_6')).toHaveTextContent('60%'))

    evento({ id: 'ltx_distilled_0_9_6', fase: 'concluido', bytes: 100, total: 100 })
    evento({ id: 'ltx_t5xxl_fp8', fase: 'concluido', bytes: 100, total: 100 })
    await waitFor(() => expect(screen.getByTestId('chip-status')).toHaveTextContent('instalado'))
    expect(screen.queryByTestId('pacote-instalar')).not.toBeInTheDocument()
    expect(on_instalado).toHaveBeenCalledTimes(1)
  })

  it('pacote parcial mostra só o que falta no botão', async () => {
    const p = pacote_ltx()
    p.estado = 'parcial'
    p.faltam_bytes = 5.5 * GB
    p.arquivos[0].estado = 'instalado'
    api.listar_pacotes_movimento.mockResolvedValue([p])
    render(<PacoteMovimento pacote_id="ltx" />)
    expect(await screen.findByTestId('pacote-instalar')).toHaveTextContent('5.5 GB')
  })

  it('erro de um arquivo mostra a mensagem e libera o botão', async () => {
    const usuario = userEvent.setup()
    render(<PacoteMovimento pacote_id="ltx" />)
    await usuario.click(await screen.findByTestId('pacote-instalar'))
    await waitFor(() => expect(screen.queryByTestId('pacote-instalar')).not.toBeInTheDocument())
    evento({ id: 'ltx_t5xxl_fp8', fase: 'erro', erro: 'Falha: rede caiu', sugestao: 'Tente de novo.' })
    expect(await screen.findByTestId('pacote-erro')).toHaveTextContent('rede caiu')
    expect(screen.getByTestId('pacote-erro')).toHaveTextContent('Tente de novo.')
    expect(await screen.findByTestId('pacote-instalar')).toBeInTheDocument()
  })

  it('pacote inexistente mostra o erro de carga', async () => {
    render(<PacoteMovimento pacote_id="wan" />)
    expect(await screen.findByTestId('pacote-erro-carga')).toHaveTextContent('Pacote de movimento não encontrado.')
  })

  it('a seção Modelos lista os pacotes e esconde do catálogo os arquivos de pacote', async () => {
    api.listar_modelos.mockResolvedValue([
      { id: 'sdxl', nome: 'SDXL', tipo: 'checkpoint', arquivo: 'a', tamanho_bytes: 10, url: 'u', estado: 'ausente' },
      { id: 'ltx_t5xxl_fp8', nome: 'T5-XXL fp8', tipo: 'text_encoder', pacote: 'ltx', arquivo: 'b', tamanho_bytes: 10, url: 'u', estado: 'ausente' },
    ])
    api.listar_pacotes_movimento.mockResolvedValue([pacote_ltx(), { ...pacote_ltx(), id: 'wan', nome: 'Wan 2.2 5B' }])
    render(<SecaoModelos />)
    await screen.findByTestId('modelo-sdxl')
    expect(screen.queryByTestId('modelo-ltx_t5xxl_fp8')).not.toBeInTheDocument()
    expect(await screen.findByTestId('pacote-ltx')).toBeInTheDocument()
    expect(await screen.findByTestId('pacote-wan')).toBeInTheDocument()
  })
})
