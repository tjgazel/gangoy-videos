// estado_tela, url_midia e progresso_job.
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { url_midia } from '@/api'
import { API_BASE } from '@/config'
import { rotulo_referencia } from '@/rotulos'
import { EstadoTela } from '@/componentes/comum/estado_tela'
import { ProgressoJob } from '@/componentes/comum/progresso_job'
import type { JobFila } from '@/stores/fila'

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

describe('estado_tela', () => {
  it('estado de erro chama on_tentar', async () => {
    const on_tentar = vi.fn()
    const { container } = render(
      <EstadoTela estado="erro" mensagem="Falhou ao carregar" sugestao="Verifique o servidor" on_tentar={on_tentar} />,
    )

    expect(container.textContent).toContain('Falhou ao carregar')
    expect(container.textContent).toContain('Verifique o servidor')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(on_tentar).toHaveBeenCalledTimes(1)
    sem_vazamento(container)
  })

  it('estado carregando tem aria-label Carregando', () => {
    const { container } = render(<EstadoTela estado="carregando" />)

    expect(screen.getByLabelText('Carregando')).toBeInTheDocument()
    sem_vazamento(container)
  })

  it('estado vazio mostra o texto e o slot acao_vazio', () => {
    const { container } = render(
      <EstadoTela estado="vazio" texto_vazio="Nada por aqui" acao_vazio={<button data-testid="criar">Criar</button>} />,
    )

    expect(container.textContent).toContain('Nada por aqui')
    expect(screen.getByTestId('criar')).toBeInTheDocument()
    sem_vazamento(container)
  })
})

describe('url_midia', () => {
  it('url_midia codifica cada segmento mas preserva as barras', () => {
    expect(url_midia('a b', 'cena_1/vídeo final.mp4')).toBe(
      `${API_BASE}/api/midia/a%20b/cena_1/v%C3%ADdeo%20final.mp4`,
    )
  })
})

const job = (extra: Partial<JobFila> = {}): JobFila => ({
  id: 'j1',
  nome: 'render_video',
  gpu: null,
  prioridade: 'batch',
  status: 'executando',
  mensagem: null,
  sugestao: null,
  referencia: 'video:p1:cena_2',
  progresso: 35,
  etapa: 'Gerando quadros',
  cancelado_em: null,
  ...extra,
})

describe('progresso_job', () => {
  it('job executando mostra rótulo, porcentagem, etapa e o botão cancelar', async () => {
    const on_cancelar = vi.fn()
    const { container } = render(<ProgressoJob job={job()} on_cancelar={on_cancelar} />)

    expect(container.textContent).toContain('Vídeo · cena 2')
    expect(container.textContent).toContain('35%')
    expect(container.textContent).toContain('Gerando quadros')
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByLabelText('Cancelar Vídeo · cena 2'))
    expect(on_cancelar).toHaveBeenCalledTimes(1)
    sem_vazamento(container)
  })

  it('job concluído não mostra o botão de cancelar', () => {
    const { container } = render(<ProgressoJob job={job({ status: 'concluido', progresso: 100 })} />)

    expect(container.querySelector('[aria-label^="Cancelar"]')).toBeNull()
    expect(container.textContent).toContain('Concluído')
    sem_vazamento(container)
  })

  it('interrompido com cancelado_em mostra "Cancelado"', () => {
    const { container } = render(
      <ProgressoJob job={job({ status: 'interrompido', cancelado_em: 1700000000000 })} />,
    )

    expect(container.textContent).toContain('Cancelado')
    expect(container.textContent).not.toContain('Interrompido')
    expect(container.querySelector('[aria-label^="Cancelar"]')).toBeNull()
    sem_vazamento(container)
  })

  it('modo compacto não mostra a etapa', () => {
    render(<ProgressoJob job={job()} compacto />)
    expect(screen.queryByTestId('progresso-etapa')).toBeNull()
  })

  it('rotula as demais referências e cai no nome do job sem referência', () => {
    expect(rotulo_referencia('imagem:p1:cena_2', 'render_imagem')).toBe('Imagem · cena 2')
    expect(rotulo_referencia('voz:p1:cena_3', 'sintetizar_voz')).toBe('Voz · cena 3')
    expect(rotulo_referencia('export:p1:final', 'exportar')).toBe('Exportação final')
    expect(rotulo_referencia('enredo:p1', 'gerar_enredo')).toBe('Roteiro')
    expect(rotulo_referencia(null, 'render_video')).toBe('Gerando vídeo')
  })
})
