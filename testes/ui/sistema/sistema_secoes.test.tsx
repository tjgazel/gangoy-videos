// frontend-react · 4.8 · Sistema, parte 2: secao_workspace, seletor_gpu_comfyui e seletor_gpu_voz
// (porte de testes/ui/secao_workspace, seletor_gpu_comfyui e seletor_gpu_voz).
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
import { SeletorGpuComfyui } from '@/componentes/sistema/seletor_gpu_comfyui'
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

describe('seletor_gpu_comfyui', () => {
  it('lista as GPUs, marca a atual e grava ao trocar, com o aviso de reinício', async () => {
    const gravar = vi.fn(async () => undefined)
    const carregar = vi.fn(async () => ({ gpus, gpu_comfyui: '0', gpu_comfyui_fixa: false }))
    render(<SeletorGpuComfyui carregar={carregar} gravar={gravar} />)
    const opcoes = await screen.findAllByRole('radio')
    expect(opcoes).toHaveLength(2)
    expect(screen.getByText(/GPU A/)).toBeInTheDocument()
    expect(screen.getByText(/GPU B/)).toBeInTheDocument()
    expect(opcoes[0]).toBeChecked()

    await userEvent.click(opcoes[1])
    await waitFor(() => expect(gravar).toHaveBeenCalledWith('1'))
    expect(await screen.findByText(/Reinicie o ComfyUI para usar a GPU nova/)).toBeInTheDocument()
  })

  it('fica desabilitado quando fixo pela variável', async () => {
    const carregar = async () => ({ gpus, gpu_comfyui: '1', gpu_comfyui_fixa: true })
    render(<SeletorGpuComfyui carregar={carregar} gravar={vi.fn()} />)
    const opcoes = await screen.findAllByRole('radio')
    expect(opcoes.every((o) => o.hasAttribute('disabled'))).toBe(true)
    expect(screen.getByTestId('gpu-fixa')).toHaveTextContent('GANGOY_GPU_COMFYUI')
  })
})

describe('seletor_gpu_voz', () => {
  const AVISO = 'A voz vai dividir a placa com o ComfyUI; gerar imagem e voz ao mesmo tempo pode faltar memória.'

  it('lista "Automática" e as GPUs, marca a atual e grava ao trocar', async () => {
    const gravar = vi.fn(async () => undefined)
    const carregar = vi.fn(async () => ({ gpus, gpu_voz: 'auto', gpu_comfyui: '0' }))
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
    const carregar = async () => ({ gpus, gpu_voz: 'auto', gpu_comfyui: '1' })
    render(<SeletorGpuVoz carregar={carregar} gravar={gravar} />)
    await waitFor(() => expect(screen.getAllByRole('radio')).toHaveLength(3))
    const opcoes = screen.getAllByRole('radio')
    expect(screen.queryByTestId('gpu-voz-aviso')).toBeNull()

    await userEvent.click(opcoes[2])
    await waitFor(() => expect(gravar).toHaveBeenCalledWith('1'))
    expect(await screen.findByTestId('gpu-voz-aviso')).toHaveTextContent(AVISO)
  })

  it('já salva igual à do ComfyUI: o aviso aparece ao abrir', async () => {
    const carregar = async () => ({ gpus, gpu_voz: '0', gpu_comfyui: '0' })
    render(<SeletorGpuVoz carregar={carregar} gravar={vi.fn()} />)
    expect(await screen.findByText(AVISO)).toBeInTheDocument()
  })
})
