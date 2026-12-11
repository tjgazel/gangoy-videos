// referencias-visuais · 5.1 · Área "Referência visual" no card da ficha (gerar, escolher, aprovar, trocar, remover).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  listar_personagens: vi.fn(),
  obter_pipeline: vi.fn(),
  gerar_candidatas_referencia: vi.fn(),
  aprovar_referencia: vi.fn(),
  remover_referencia: vi.fn(),
}))
vi.mock('@/api', async (original) => ({ ...(await original<typeof import('@/api')>()), ...api }))

import { ErroApi, type Personagem } from '@/api'
import { CardPersonagem } from '@/componentes/serie/card_personagem'
import { reiniciar_fila, useFilaStore, type JobFila } from '@/stores/fila'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'

type Ref = Personagem['referencia']
const VAZIA: Ref = { aprovada: false, url: null, indice: null, desatualizada: false, candidatas: [], gerando: false }
const cand = (n: number) => ({ indice: n, url: `/api/midia/p1/fichas/f1/candidata_${n}.png?v=${n}` })
const CANDIDATAS = [1, 2, 3, 4].map(cand)
const APROVADA: Ref = { aprovada: true, url: '/api/midia/p1/fichas/f1/referencia.png?v=9', indice: 3, desatualizada: false, candidatas: CANDIDATAS, gerando: false }

function ficha(referencia: Ref, extra: Partial<Personagem> = {}): Personagem {
  return {
    id: 'f1', projeto_id: 'p1', nome: 'Ana', descricao_visual: 'ruiva', seed: 's', voz: 'pf_ana', genero: 'feminino',
    tipo: 'personagem', faixa_etaria: null, origem: 'usuario', criado_em: 1, referencia, ...extra,
  } as Personagem
}

// O card recebe a ficha da store, como na etapa; recarregar_personagens (mock) a atualiza.
function Cartao() {
  const f = useProjetoAtualStore((s) => s.fichas[0])
  return <CardPersonagem personagem={f} vozes={[]} salvar={async () => {}} />
}

function job(i: number, status: JobFila['status'], progresso = 0): JobFila {
  return {
    id: `j${i}`, nome: 'render_referencia', gpu: null, prioridade: 'interativo', status, mensagem: null, sugestao: null,
    referencia: `ref_visual:f1:${i}`, progresso,
  }
}

function montar(f: Personagem) {
  api.listar_personagens.mockResolvedValue([f])
  useProjetoAtualStore.setState({ id: 'p1', personagens: [f], fichas: [f] })
  return render(<Cartao />)
}

let erro: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erro = vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.values(api).forEach((m) => m.mockReset())
  api.obter_pipeline.mockResolvedValue({ etapas: [] })
  reiniciar_projeto_atual()
  reiniciar_fila()
})
afterEach(() => {
  expect(erro).not.toHaveBeenCalled()
  erro.mockRestore()
  cleanup()
})

describe('área Referência visual do card', () => {
  it('sem referência mostra "Gerar referência" e o avatar com a inicial', () => {
    montar(ficha(VAZIA))
    expect(screen.getByText('Referência visual')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gerar referência' })).toBeEnabled()
    expect(screen.queryByTestId('personagem-avatar-imagem')).toBeNull()
  })

  it('gerar, ver o progresso das 4 posições, escolher a terceira e aprovar com indice 3', async () => {
    const user = userEvent.setup()
    montar(ficha(VAZIA))
    api.gerar_candidatas_referencia.mockResolvedValue({ jobs: [1, 2, 3, 4].map((i) => job(i, 'pendente')) })
    await user.click(screen.getByRole('button', { name: 'Gerar referência' }))
    expect(api.gerar_candidatas_referencia).toHaveBeenCalledWith('f1')
    await waitFor(() => expect(screen.getByTestId('referencia-posicao-1')).toBeInTheDocument())
    act(() => useFilaStore.getState().aplicar(job(2, 'executando', 40)))
    expect(screen.getAllByTestId(/^referencia-posicao-/)).toHaveLength(4)
    expect(within(screen.getByTestId('referencia-posicao-2')).getByText('Gerando 40%')).toBeInTheDocument()
    expect(within(screen.getByTestId('referencia-posicao-1')).getByText('Na fila')).toBeInTheDocument()

    // os 4 jobs concluem e a ficha volta com as candidatas
    api.listar_personagens.mockResolvedValue([ficha({ ...VAZIA, candidatas: CANDIDATAS })])
    act(() => { for (const i of [1, 2, 3, 4]) useFilaStore.getState().aplicar(job(i, 'concluido', 100)) })
    const terceira = await screen.findByRole('button', { name: 'Candidata 3' })
    expect(screen.getByRole('button', { name: 'Aprovar' })).toBeDisabled()
    await user.click(terceira)
    expect(terceira).toHaveAttribute('aria-pressed', 'true')

    api.aprovar_referencia.mockResolvedValue(ficha(APROVADA))
    api.listar_personagens.mockResolvedValue([ficha(APROVADA)])
    await user.click(screen.getByRole('button', { name: 'Aprovar' }))
    expect(api.aprovar_referencia).toHaveBeenCalledWith('f1', 3)
    const img = await screen.findByTestId('referencia-imagem')
    expect(img).toHaveAttribute('src', expect.stringContaining('referencia.png?v=9'))
  })

  it('candidatas, aprovada e avatar levam o token de sessão (o <img> não manda header)', () => {
    const w = window as unknown as { gangoy?: { token?: string } }
    w.gangoy = { token: 'tok' }
    try {
      montar(ficha(APROVADA))
      expect(screen.getByTestId('referencia-imagem').getAttribute('src')).toContain('referencia.png?v=9&t=tok')
      expect(screen.getByTestId('personagem-avatar-imagem').getAttribute('src')).toContain('referencia.png?v=9&t=tok')
      const srcs = [...document.querySelectorAll('img')].map((i) => i.getAttribute('src') ?? '')
      expect(srcs.some((s) => s.includes('candidata_1.png?v=1&t=tok'))).toBe(true)
    } finally {
      delete w.gangoy
    }
  })

  it('"Gerar outras" mantém a aprovada à vista e "Remover referência" volta ao estado sem referência com as candidatas', async () => {
    const user = userEvent.setup()
    montar(ficha(APROVADA))
    expect(screen.getByTestId('referencia-imagem')).toBeInTheDocument()
    api.gerar_candidatas_referencia.mockResolvedValue({ jobs: [1, 2, 3, 4].map((i) => job(i, 'pendente')) })
    await user.click(screen.getByRole('button', { name: 'Gerar outras' }))
    expect(api.gerar_candidatas_referencia).toHaveBeenCalledWith('f1')
    await waitFor(() => expect(screen.getByTestId('referencia-posicao-4')).toBeInTheDocument())
    expect(screen.getByTestId('referencia-imagem')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gerar outras' })).toBeDisabled()

    act(() => { for (const i of [1, 2, 3, 4]) useFilaStore.getState().aplicar(job(i, 'concluido', 100)) })
    await waitFor(() => expect(screen.queryByTestId('referencia-posicao-1')).toBeNull())
    api.remover_referencia.mockResolvedValue(ficha({ ...VAZIA, candidatas: CANDIDATAS }))
    api.listar_personagens.mockResolvedValue([ficha({ ...VAZIA, candidatas: CANDIDATAS })])
    await user.click(screen.getByRole('button', { name: 'Remover referência' }))
    expect(api.remover_referencia).toHaveBeenCalledWith('f1')
    await waitFor(() => expect(screen.queryByTestId('referencia-imagem')).toBeNull())
    expect(screen.getByRole('button', { name: 'Candidata 1' })).toBeInTheDocument()
  })

  it('referência desatualizada mostra o aviso ao lado da imagem, com "Gerar outras"', () => {
    montar(ficha({ ...APROVADA, desatualizada: true }))
    expect(screen.getByText('A ficha mudou depois da aprovação')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gerar outras' })).toBeEnabled()
  })

  it('erro da API aparece no card, com a sugestão', async () => {
    const user = userEvent.setup()
    montar(ficha(VAZIA))
    api.gerar_candidatas_referencia.mockRejectedValue(new ErroApi('O kit Imagem não está instalado.', undefined, 'Instale o kit na tela Modelos.'))
    await user.click(screen.getByRole('button', { name: 'Gerar referência' }))
    const alerta = await screen.findByTestId('referencia-erro')
    expect(alerta).toHaveTextContent('O kit Imagem não está instalado.')
    expect(alerta).toHaveTextContent('Instale o kit na tela Modelos.')
    expect(screen.getByRole('button', { name: 'Gerar referência' })).toBeEnabled()
  })

  it('o avatar do personagem usa a referência aprovada; objeto e cenário mantêm o ícone', () => {
    montar(ficha(APROVADA))
    expect(screen.getByTestId('personagem-avatar-imagem')).toHaveAttribute('src', expect.stringContaining('referencia.png?v=9'))
    cleanup()
    montar(ficha(APROVADA, { tipo: 'cenario' }))
    expect(screen.queryByTestId('personagem-avatar-imagem')).toBeNull()
    expect(screen.getByTestId('personagem-icone-tipo')).toBeInTheDocument()
  })
})
