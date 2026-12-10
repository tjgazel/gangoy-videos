// frontend-react · 4.8 · Sistema, parte 2: secao_workspace, placas_comfyui e seletor_gpu_voz
// (porte de testes/ui/secao_workspace e seletor_gpu_voz; placas_comfyui é da change kits-e-motores · 4.2).
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  obter_workspace: vi.fn(),
  mover_workspace: vi.fn(),
  abrir_workspace: vi.fn(),
  obter_status: vi.fn(),
}))

vi.mock('@/api', () => ({ ...api }))

import { SecaoWorkspace } from '@/componentes/sistema/secao_workspace'
import type { PlacaApi } from '@/api'
import { PlacasComfyui } from '@/componentes/sistema/placas_comfyui'
import { SeletorGpuVoz } from '@/componentes/sistema/seletor_gpu_voz'

const gpus = [
  { nome: 'GPU A', vram_total_gb: 12 },
  { nome: 'GPU B', vram_total_gb: 6 },
]

let erros: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erros = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  expect(erros).not.toHaveBeenCalled()
  erros.mockRestore()
  // Fumaça: nada de title=/data-testid= como texto visível.
  const texto = document.body.textContent ?? ''
  expect(texto).not.toMatch(/title=|data-testid=/)
})

function erro_api(msg: string, sugestao: string): Error {
  return Object.assign(new Error(msg), { name: 'ErroApi', sugestao })
}

describe('secao_workspace', () => {
  beforeEach(() => {
    Object.values(api).forEach((f) => f.mockReset())
    api.obter_workspace.mockResolvedValue({ pronto: true, caminho: 'C:\\ws', sugestao: 'C:\\ws' })
  })

  async function digitar_e_confirmar(testid: string, caminho: string) {
    await userEvent.click(screen.getByTestId(testid))
    await userEvent.type(screen.getByTestId('entrada-caminho-workspace'), caminho)
    await userEvent.click(screen.getByTestId('btn-confirmar-caminho'))
  }

  it('Botões e erro: mover rejeitado mostra erro e sugestão e mantém o caminho atual', async () => {
    api.mover_workspace.mockRejectedValue(erro_api('Pasta de destino já existe.', 'Escolha uma pasta vazia.'))
    render(<SecaoWorkspace />)
    expect(screen.getByTestId('btn-mover-workspace')).toBeInTheDocument()
    expect(screen.getByTestId('btn-abrir-workspace')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('caminho-workspace')).toHaveTextContent('C:\\ws'))

    await digitar_e_confirmar('btn-mover-workspace', 'D:\\novo')
    // Confirmação do "mover" (era window.confirm; agora o diálogo do kit).
    await userEvent.click(await screen.findByRole('button', { name: 'Mover' }))

    await waitFor(() => expect(api.mover_workspace).toHaveBeenCalledWith('D:\\novo'))
    const erro = await screen.findByTestId('erro-workspace')
    expect(erro).toHaveTextContent('Pasta de destino já existe.')
    expect(erro).toHaveTextContent('Escolha uma pasta vazia.')
    expect(screen.getByTestId('caminho-workspace')).toHaveTextContent('C:\\ws')
  })

  it('sucesso com reiniciando espera a API voltar e recarrega', async () => {
    api.abrir_workspace.mockResolvedValue({ reiniciando: true, caminho: 'D:\\outro' })
    api.obter_status.mockRejectedValueOnce(new Error('fora')).mockResolvedValue({ nome: 'gangoy', versao: '0' })
    const recarregar = vi.fn()
    render(<SecaoWorkspace espera={{ intervalo_ms: 1, dormir: async () => {}, recarregar }} />)
    await waitFor(() => expect(screen.getByTestId('caminho-workspace')).toHaveTextContent('C:\\ws'))

    await digitar_e_confirmar('btn-abrir-workspace', 'D:\\outro')

    await waitFor(() => expect(recarregar).toHaveBeenCalledTimes(1))
    expect(api.abrir_workspace).toHaveBeenCalledWith('D:\\outro')
    expect(api.obter_status).toHaveBeenCalledTimes(2)
  })

  it('esgotado o tempo mostra que a API não voltou', async () => {
    api.abrir_workspace.mockResolvedValue({ reiniciando: true })
    api.obter_status.mockRejectedValue(new Error('fora'))
    const recarregar = vi.fn()
    render(<SecaoWorkspace espera={{ intervalo_ms: 1, limite_ms: 3, dormir: async () => {}, recarregar }} />)
    await waitFor(() => expect(screen.getByTestId('caminho-workspace')).toHaveTextContent('C:\\ws'))
    await digitar_e_confirmar('btn-abrir-workspace', 'D:\\outro')
    await waitFor(() => expect(screen.getByTestId('aviso-reinicio')).toHaveTextContent('A API não voltou; reinicie o app'))
    expect(recarregar).not.toHaveBeenCalled()
  })
})

// kits-e-motores · 4.2 · Linha por GPU com chave do ComfyUI, porta, estado e médias.
describe('placas_comfyui', () => {
  const placa = (indice: string, extra: Partial<PlacaApi> = {}): PlacaApi => ({
    indice,
    nome: `GPU ${indice}`,
    vram_total_gb: 12,
    comfyui: true,
    porta: 8188 + Number(indice),
    estado: 'ativo',
    tempo_medio_ms: { render_imagem: null, render_movimento: null },
    ...extra,
  })
  const livre = async () => ({ gpus_comfyui: ['0', '1'], gpus_comfyui_fixa: false })

  it('mostra nome, VRAM, porta, estado e médias em segundos ("—" sem histórico)', async () => {
    const carregar = async () => [
      placa('0', { tempo_medio_ms: { render_imagem: 12400, render_movimento: 95000 } }),
      placa('1', { nome: 'RTX 3060', comfyui: false, porta: null, estado: 'parado' }),
    ]
    render(<PlacasComfyui carregar={carregar} carregar_config={livre} gravar={vi.fn()} />)
    const l0 = await screen.findByTestId('placa-0')
    expect(l0).toHaveTextContent('GPU 0')
    expect(l0).toHaveTextContent('12 GB')
    expect(l0).toHaveTextContent('8188')
    expect(l0).toHaveTextContent('ativo')
    expect(l0).toHaveTextContent('12,4 s')
    expect(l0).toHaveTextContent('95 s')
    const l1 = screen.getByTestId('placa-1')
    expect(l1).toHaveTextContent('RTX 3060')
    expect(l1).toHaveTextContent('parado')
    expect(within(l1).getAllByText('—').length).toBeGreaterThanOrEqual(3)
    expect(within(l1).getByRole('switch')).not.toBeChecked()
    expect(within(l0).getByRole('switch')).toBeChecked()
  })

  it('ligar uma placa grava a lista ordenada e recarrega as placas', async () => {
    const carregar = vi.fn(async () => [placa('0', { comfyui: false, porta: null, estado: 'parado' }), placa('1')])
    const gravar = vi.fn(async () => undefined)
    render(<PlacasComfyui carregar={carregar} carregar_config={livre} gravar={gravar} />)
    await userEvent.click(within(await screen.findByTestId('placa-0')).getByRole('switch'))
    await waitFor(() => expect(gravar).toHaveBeenCalledWith(['0', '1']))
    await waitFor(() => expect(carregar).toHaveBeenCalledTimes(2))
  })

  it('com a variável GANGOY_GPU_COMFYUI as chaves ficam desabilitadas, com a explicação', async () => {
    const carregar = async () => [placa('0'), placa('1')]
    const fixa = async () => ({ gpus_comfyui: ['0'], gpus_comfyui_fixa: true })
    render(<PlacasComfyui carregar={carregar} carregar_config={fixa} gravar={vi.fn()} />)
    await screen.findByTestId('placa-0')
    await waitFor(() => expect(screen.getAllByRole('switch').every((c) => c.hasAttribute('disabled'))).toBe(true))
    expect(screen.getByTestId('placas-fixa')).toHaveTextContent('GANGOY_GPU_COMFYUI')
  })

  it('a última placa ligada não pode ser desligada', async () => {
    const carregar = async () => [placa('0'), placa('1', { comfyui: false, porta: null, estado: 'parado' })]
    render(<PlacasComfyui carregar={carregar} carregar_config={livre} gravar={vi.fn()} />)
    const l0 = await screen.findByTestId('placa-0')
    expect(within(l0).getByRole('switch')).toBeDisabled()
    expect(within(screen.getByTestId('placa-1')).getByRole('switch')).not.toBeDisabled()
    expect(screen.getByTestId('placas-minimo')).toHaveTextContent('Ao menos uma placa precisa ficar com o ComfyUI ligado.')
  })

  it('erro do PUT aparece em pt-BR e a chave volta ao estado salvo', async () => {
    const carregar = async () => [placa('0'), placa('1')]
    const gravar = vi.fn(async () => {
      throw new Error('Essa lista de placas não vale nesta máquina.')
    })
    render(<PlacasComfyui carregar={carregar} carregar_config={livre} gravar={gravar} />)
    const chave = within(await screen.findByTestId('placa-1')).getByRole('switch')
    await userEvent.click(chave)
    expect(await screen.findByTestId('placas-erro')).toHaveTextContent('Essa lista de placas não vale nesta máquina.')
    expect(within(screen.getByTestId('placa-1')).getByRole('switch')).toBeChecked()
  })

  it('enquanto alguma placa está iniciando, recarrega até sair desse estado', async () => {
    const carregar = vi.fn()
      .mockResolvedValueOnce([placa('0'), placa('1', { estado: 'iniciando' })])
      .mockResolvedValueOnce([placa('0'), placa('1', { estado: 'iniciando' })])
      .mockResolvedValue([placa('0'), placa('1', { estado: 'ativo' })])
    render(<PlacasComfyui carregar={carregar} carregar_config={livre} gravar={vi.fn()} intervalo_ms={10} />)
    expect(await screen.findByTestId('placa-1')).toHaveTextContent('iniciando')
    await waitFor(() => expect(screen.getByTestId('placa-1')).toHaveTextContent('ativo'))
    const chamadas = carregar.mock.calls.length
    await new Promise((r) => setTimeout(r, 50))
    expect(carregar.mock.calls.length).toBe(chamadas)
  })
})

describe('seletor_gpu_voz', () => {
  const AVISO = 'A voz vai dividir a placa com o ComfyUI; gerar imagem e voz ao mesmo tempo pode faltar memória.'

  it('lista "Automática" e as GPUs, marca a atual e grava ao trocar', async () => {
    const gravar = vi.fn(async () => undefined)
    const carregar = vi.fn(async () => ({ gpus, gpu_voz: 'auto', gpus_comfyui: ['0'] }))
    render(<SeletorGpuVoz carregar={carregar} gravar={gravar} />)
    await waitFor(() => expect(screen.getAllByRole('radio')).toHaveLength(3))
    const opcoes = screen.getAllByRole('radio')
    const sec = screen.getByTestId('seletor-gpu-voz')
    expect(within(sec).getByText('GPU da voz')).toBeInTheDocument()
    expect(sec).toHaveTextContent('Voz local (VoxCPM2) e checagem rodam na GPU escolhida. A troca vale na próxima síntese.')
    expect(sec).toHaveTextContent('Automática (recomendada)')
    expect(opcoes).toHaveLength(3)
    expect(opcoes[0]).toBeChecked()
    expect(sec).not.toHaveTextContent(AVISO)

    await userEvent.click(opcoes[2])
    await waitFor(() => expect(gravar).toHaveBeenCalledWith('1'))
    expect(sec).not.toHaveTextContent(AVISO)
  })

  it('com a mesma GPU do ComfyUI, mostra o aviso de que a placa será dividida', async () => {
    const gravar = vi.fn(async () => undefined)
    const carregar = async () => ({ gpus, gpu_voz: 'auto', gpus_comfyui: ['1'] })
    render(<SeletorGpuVoz carregar={carregar} gravar={gravar} />)
    await waitFor(() => expect(screen.getAllByRole('radio')).toHaveLength(3))
    const opcoes = screen.getAllByRole('radio')
    expect(screen.queryByTestId('gpu-voz-aviso')).toBeNull()

    await userEvent.click(opcoes[2])
    await waitFor(() => expect(gravar).toHaveBeenCalledWith('1'))
    expect(await screen.findByTestId('gpu-voz-aviso')).toHaveTextContent(AVISO)
  })

  it('já salva igual à do ComfyUI: o aviso aparece ao abrir', async () => {
    const carregar = async () => ({ gpus, gpu_voz: '0', gpus_comfyui: ['0'] })
    render(<SeletorGpuVoz carregar={carregar} gravar={vi.fn()} />)
    expect(await screen.findByText(AVISO)).toBeInTheDocument()
  })
})
