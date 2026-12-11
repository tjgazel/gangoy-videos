// cabecalho_pagina e chip_status.
import { render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STATUS_UI, rotulo_job } from '@/rotulos'
import { CabecalhoPagina } from '@/componentes/comum/cabecalho_pagina'
import { ChipStatus } from '@/componentes/comum/chip_status'

let erro: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erro = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  expect(erro).not.toHaveBeenCalled()
  erro.mockRestore()
})

function sem_vazamento(container: HTMLElement) {
  expect(container.textContent).not.toContain('title=')
  expect(container.textContent).not.toContain('data-testid=')
}

describe('cabecalho_pagina', () => {
  it('renderiza h1, subtítulo e o slot de ações', () => {
    const { container } = render(
      <CabecalhoPagina titulo="Voz" subtitulo="Vozes das cenas" acoes={<button data-testid="acao">Gerar</button>} />,
    )

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Voz')
    expect(container.textContent).toContain('Vozes das cenas')
    expect(screen.getByTestId('acao')).toHaveTextContent('Gerar')
    expect(within(screen.getByTestId('cabecalho-pagina')).getByTestId('acao')).toBeInTheDocument()
    sem_vazamento(container)
  })
})

describe('chip_status', () => {
  it('chip de erro mostra texto, ícone e cor', () => {
    const { container } = render(<ChipStatus status="erro" />)
    const chip = screen.getByTestId('chip-status')

    expect(chip).toHaveTextContent('Erro')
    expect(chip.querySelector('svg.lucide-circle-alert')).not.toBeNull()
    expect(chip).toHaveAttribute('data-cor', 'error')
    sem_vazamento(container)
  })

  it('status fora do mapa mostra o próprio valor', () => {
    const { container } = render(<ChipStatus status="xyz" />)

    expect(screen.getByTestId('chip-status')).toHaveTextContent('xyz')
    expect(screen.getByTestId('chip-status')).toHaveAttribute('data-cor', 'grey')
    sem_vazamento(container)
  })

  it('STATUS_UI cobre status de job e de etapa', () => {
    for (const s of ['pendente', 'executando', 'concluido', 'erro', 'interrompido', 'bloqueada', 'andamento', 'pronta']) {
      expect(STATUS_UI[s], s).toBeDefined()
      expect(STATUS_UI[s].texto.length).toBeGreaterThan(0)
      const { unmount } = render(<ChipStatus status={s} />)
      expect(screen.getByTestId('chip-status').querySelector('svg')).not.toBeNull()
      unmount()
    }
  })

  it('rotulo_job traduz nomes conhecidos', () => {
    expect(rotulo_job('sintetizar_voz')).toBe('Sintetizando voz')
    expect(rotulo_job('criar_voz_personagem')).toBe('Criando a voz do personagem')
    expect(rotulo_job('gerar_enredo')).toBe('Gerando roteiro')
    expect(rotulo_job('estudar_video')).toBe('Estudando vídeo de referência')
    expect(rotulo_job('resumir_canal')).toBe('Resumindo o canal de referência')
    // pacote-publicacao: os jobs do pacote também têm nome amigável na fila.
    expect(rotulo_job('gerar_pacote')).toBe('Gerando o pacote do episódio')
    expect(rotulo_job('render_capa')).toBe('Gerando a capa')
    expect(rotulo_job('compor_capa')).toBe('Compondo a capa')
    expect(rotulo_job('gerar_descricao')).toBe('Gerando descrição e tags')
    expect(rotulo_job('outro')).toBe('outro')
  })
})
