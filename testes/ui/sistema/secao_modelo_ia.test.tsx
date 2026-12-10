// modelo-padrao · 5.2 · Seção "Modelo de IA" da tela Sistema.
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  listar_modelos_ollama: vi.fn(),
  definir_modelo_ollama: vi.fn(),
}))
vi.mock('@/api', () => ({ ...api }))

import { SecaoModeloIa } from '@/componentes/sistema/secao_modelo_ia'

const GB = 1024 ** 3
const lista = (extra = {}) => ({
  modelos: [
    { nome: 'qwen-vl:7b', tamanho_bytes: 5 * GB, cabe_na_vram: true },
    { nome: 'llama-vl:70b', tamanho_bytes: 40.04 * GB, cabe_na_vram: false },
  ],
  escolhido: null,
  escolhido_instalado: false,
  sugerido: 'qwen-vl:7b',
  vram_total_gb: 12,
  ...extra,
})

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset())
})

describe('SecaoModeloIa', () => {
  it('sem modelo gravado vem com o sugerido e o texto de sugestão, sem gravar', async () => {
    api.listar_modelos_ollama.mockResolvedValue(lista())
    render(<SecaoModeloIa />)
    expect(await screen.findByText('Sugestão: confirme em Salvar')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Modelo' })).toHaveTextContent('qwen-vl:7b · 5,0 GB')
    expect(api.definir_modelo_ollama).not.toHaveBeenCalled()
  })

  it('Salvar grava o modelo escolhido e o texto de sugestão some', async () => {
    const user = userEvent.setup()
    api.listar_modelos_ollama.mockResolvedValue(lista())
    api.definir_modelo_ollama.mockResolvedValue(lista({ escolhido: 'qwen-vl:7b', escolhido_instalado: true }))
    render(<SecaoModeloIa />)
    await screen.findByText('Sugestão: confirme em Salvar')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(api.definir_modelo_ollama).toHaveBeenCalledWith('qwen-vl:7b'))
    await waitFor(() => expect(screen.queryByText('Sugestão: confirme em Salvar')).not.toBeInTheDocument())
  })

  it('modelo que não cabe na VRAM mostra o aviso e o Salvar continua habilitado', async () => {
    const user = userEvent.setup()
    api.listar_modelos_ollama.mockResolvedValue(lista())
    render(<SecaoModeloIa />)
    await screen.findByText('Sugestão: confirme em Salvar')
    expect(screen.queryByText(/não cabe na memória de vídeo/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Modelo' }))
    await user.click(await screen.findByRole('option', { name: /llama-vl:70b/ }))
    expect(screen.getByText(/não cabe na memória de vídeo/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled()
  })

  it('modelo gravado que não está instalado avisa e pede outra escolha', async () => {
    api.listar_modelos_ollama.mockResolvedValue(lista({ escolhido: 'sumiu:1b', escolhido_instalado: false }))
    render(<SecaoModeloIa />)
    expect(await screen.findByText(/sumiu:1b/)).toBeInTheDocument()
    expect(screen.getByText(/não está mais instalado/)).toBeInTheDocument()
    expect(screen.queryByText('Sugestão: confirme em Salvar')).not.toBeInTheDocument()
  })

  it('lista vazia diz como instalar um modelo com visão e não mostra o Salvar', async () => {
    api.listar_modelos_ollama.mockResolvedValue(lista({ modelos: [], sugerido: null }))
    render(<SecaoModeloIa />)
    expect(await screen.findByText(/Nenhum modelo com visão instalado/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument()
  })

  it('Ollama desligado mostra a mensagem, a sugestão e Tentar de novo', async () => {
    const user = userEvent.setup()
    const erro = Object.assign(new Error('O Ollama não está respondendo.'), { sugestao: 'Ligue o Ollama em Ferramentas.' })
    api.listar_modelos_ollama.mockRejectedValueOnce(erro).mockResolvedValue(lista())
    render(<SecaoModeloIa />)
    expect(await screen.findByText('O Ollama não está respondendo.')).toBeInTheDocument()
    expect(screen.getByText('Ligue o Ollama em Ferramentas.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('combobox', { name: 'Modelo' })).toBeInTheDocument()
    expect(api.listar_modelos_ollama).toHaveBeenCalledTimes(2)
  })
})
