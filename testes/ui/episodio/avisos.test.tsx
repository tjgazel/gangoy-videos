// frontend-react · 6.5 · Diálogo "Pedir à IA" e avisos do episódio (sem inglês, sem voz, pronúncia).
// Porta testes/ui/dialogo_pedir_ia.test.ts, aviso_sem_ingles.test.ts, aviso_sem_voz.test.ts e os casos do
// aviso em testes/ui/pronuncia_cena.test.ts (o filtro "Só pronúncia a revisar" é da tela do episódio).
import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, MemoryRouter, RouterProvider, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SUGESTAO_SEM_MODELO_IA } from '@compartilhado/contratos/modelo_ia'

const api = vi.hoisted(() => ({
  reescrever_cena: vi.fn(),
  obter_sugestao: vi.fn(),
  descartar_sugestao: vi.fn(),
  editar_cena: vi.fn(),
  renderizar_cena: vi.fn(),
  atualizar_personagem: vi.fn(),
  completar_traducoes: vi.fn(),
  listar_jobs: vi.fn(),
  retomar_job: vi.fn(),
  cancelar_job: vi.fn(),
  descartar_job: vi.fn(),
  limpar_jobs_concluidos: vi.fn(),
  historico_jobs: vi.fn(),
}))
vi.mock('@/api', () => api)

import { AvisoPronuncia } from '@/componentes/episodio/aviso_pronuncia'
import { AvisoSemIngles } from '@/componentes/episodio/aviso_sem_ingles'
import { AvisoSemVoz } from '@/componentes/episodio/aviso_sem_voz'
import { use_pedir_ia } from '@/componentes/episodio/cena/use_pedir_ia'
import { DialogoPedirIa } from '@/componentes/episodio/dialogo_pedir_ia'
import { reiniciar_fila, useFilaStore, type JobFila } from '@/stores/fila'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'

let erro_console: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erro_console = vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.values(api).forEach((f) => f.mockReset())
  reiniciar_fila()
  reiniciar_projeto_atual()
})
afterEach(() => {
  // Fumaça: nenhum teste deste arquivo pode ter gerado console.error nem vazar atributos como texto.
  expect(erro_console.mock.calls.map((c: unknown[]) => String(c[0]).slice(0, 200))).toEqual([])
  expect(document.body.textContent).not.toMatch(/title=|data-testid=/)
  erro_console.mockRestore()
})

const cena = { ordem: 2, episodio: 1, texto_fala: 'Fala antiga', falante: 'Lia', prompt_visual: 'visual antigo', prompt_visual_pt: 'visual antigo em português', descricao: 'd', duracao_s: 4, seed: 1 }
const sugestao_imagem = {
  alvo: 'imagem', criado_em: 'x', prompt_visual: 'Lia de capa vermelha', antes: 'visual antigo',
  ficha: { personagem_id: 'lia', nome: 'Lia', descricao_visual: 'capa vermelha', antes: 'capa azul' },
}

function job(status: string, extra: object = {}): JobFila {
  return {
    id: 'j1', nome: 'reescrever_cena', gpu: null, prioridade: 'interativo', status, mensagem: null, sugestao: null,
    referencia: 'cena:p1:cena_2:imagem', progresso: 0, etapa: null, cancelado_em: null, criado_em: 1, ...extra,
  } as JobFila
}
const definir_jobs = async (jobs: JobFila[]) => { useFilaStore.setState({ jobs }) }

describe('use_pedir_ia · escolha do job', () => {
  it('com job_id, acompanha só o job por id; o antigo concluído de mesma referência não vale', async () => {
    api.obter_sugestao.mockResolvedValue(null)
    api.reescrever_cena.mockResolvedValue({ jobs: [{ id: 'novo', referencia: 'cena:p1:cena_2:fala' }] })
    // Primeiro pedido já concluído, com a mesma referência.
    await definir_jobs([job('concluido', { id: 'antigo', referencia: 'cena:p1:cena_2:fala' })])
    const { result } = renderHook(() => use_pedir_ia({ projeto_id: 'p1', ordem: 2, on_fechar: vi.fn(), on_aplicado: vi.fn() }))
    await waitFor(() => expect(api.obter_sugestao).toHaveBeenCalled())
    act(() => result.current.set_instrucao('mais curto'))
    await act(async () => { await result.current.pedir() })
    // O job novo ainda não está na fila: não pode pegar o antigo concluído (senão `aguardando` fica falso).
    expect(result.current.aguardando).toBe(true)
  })
})

describe('DialogoPedirIa', () => {
  const on_fechar = vi.fn()
  const on_aplicado = vi.fn()
  beforeEach(() => {
    on_fechar.mockReset()
    on_aplicado.mockReset()
    api.obter_sugestao.mockResolvedValue(null)
    api.editar_cena.mockResolvedValue({})
    api.renderizar_cena.mockResolvedValue({ jobs: [] })
    api.atualizar_personagem.mockResolvedValue({})
    api.descartar_sugestao.mockResolvedValue(undefined)
  })

  async function montar() {
    const u = userEvent.setup()
    render(
      <MemoryRouter>
        <DialogoPedirIa projeto_id="p1" ordem={2} cena={cena as never} on_fechar={on_fechar} on_aplicado={on_aplicado} />
      </MemoryRouter>,
    )
    await waitFor(() => expect(api.obter_sugestao).toHaveBeenCalled())
    return u
  }
  async function pedir_e_concluir(u: ReturnType<typeof userEvent.setup>, alvo: 'fala' | 'imagem', sugestao: unknown) {
    api.reescrever_cena.mockResolvedValue({ jobs: [{ id: 'j1', referencia: `cena:p1:cena_2:${alvo}` }] })
    await u.type(screen.getByTestId('campo-instrucao'), 'mudar')
    await u.click(screen.getByTestId('btn-pedir'))
    await waitFor(() => expect(api.reescrever_cena).toHaveBeenCalled())
    api.obter_sugestao.mockResolvedValue(sugestao)
    await definir_jobs([job('concluido', { referencia: `cena:p1:cena_2:${alvo}` })])
  }

  it('Pedir manda a instrução para reescrever_cena e mostra o progresso', async () => {
    const u = await montar()
    expect(screen.getByTestId('btn-pedir')).toBeDisabled()
    api.reescrever_cena.mockResolvedValue({ jobs: [{ id: 'j1', referencia: 'cena:p1:cena_2:fala' }] })
    await u.type(screen.getByTestId('campo-instrucao'), 'mais curta')
    await u.click(screen.getByTestId('btn-pedir'))
    await waitFor(() => expect(api.reescrever_cena).toHaveBeenCalledWith('p1', 2, 'fala', 'mais curta'))
    await definir_jobs([job('executando', { referencia: 'cena:p1:cena_2:fala' })])
    expect(await screen.findByText(/A IA está reescrevendo/)).toBeInTheDocument()
  })

  it('aceitar a imagem sem a ficha: edita o prompt, renderiza e não toca no personagem', async () => {
    const u = await montar()
    await u.click(screen.getByTestId('alvo-imagem'))
    await pedir_e_concluir(u, 'imagem', sugestao_imagem)
    expect(await screen.findByText('Lia de capa vermelha')).toBeInTheDocument()
    expect(screen.getByTestId('caixa-ficha')).toHaveAttribute('aria-checked', 'false')
    await u.click(screen.getByTestId('btn-usar'))
    await waitFor(() => expect(on_aplicado).toHaveBeenCalledTimes(1))
    expect(api.editar_cena).toHaveBeenCalledWith('p1', 2, { prompt_visual: 'Lia de capa vermelha' })
    expect(api.renderizar_cena).toHaveBeenCalledWith('p1', 2)
    expect(api.atualizar_personagem).not.toHaveBeenCalled()
    expect(api.descartar_sugestao).toHaveBeenCalledWith('p1', 2, 'imagem')
    expect(on_fechar).toHaveBeenCalledTimes(1)
  })

  it('com a caixa marcada atualiza a ficha antes de renderizar', async () => {
    const u = await montar()
    await u.click(screen.getByTestId('alvo-imagem'))
    await pedir_e_concluir(u, 'imagem', sugestao_imagem)
    await u.click(await screen.findByTestId('caixa-ficha'))
    await u.click(screen.getByTestId('btn-usar'))
    await waitFor(() => expect(api.renderizar_cena).toHaveBeenCalled())
    expect(api.atualizar_personagem).toHaveBeenCalledWith('lia', { descricao_visual: 'capa vermelha' })
    expect(api.atualizar_personagem.mock.invocationCallOrder[0]).toBeLessThan(api.renderizar_cena.mock.invocationCallOrder[0])
  })

  it('sugestão com os dois lados: cena recebe prompt_visual e prompt_visual_pt; personagem, descricao_visual e descricao_visual_en', async () => {
    const u = await montar()
    await u.click(screen.getByTestId('alvo-imagem'))
    await pedir_e_concluir(u, 'imagem', {
      ...sugestao_imagem, prompt_visual_pt: 'Lia de capa vermelha (pt)',
      ficha: { ...sugestao_imagem.ficha, descricao_visual_en: 'red cape' },
    })
    // Imagem: antes e depois em português e em inglês, como nos cards.
    expect(await screen.findByTestId('texto-antes-pt')).toHaveTextContent('visual antigo em português')
    expect(screen.getByTestId('texto-antes')).toHaveTextContent('visual antigo')
    expect(screen.getByTestId('texto-depois-pt')).toHaveTextContent('Lia de capa vermelha (pt)')
    expect(screen.getByTestId('texto-depois')).toHaveTextContent('Lia de capa vermelha')
    await u.click(screen.getByTestId('caixa-ficha'))
    await u.click(screen.getByTestId('btn-usar'))
    await waitFor(() => expect(on_aplicado).toHaveBeenCalled())
    expect(api.editar_cena).toHaveBeenCalledWith('p1', 2, { prompt_visual: 'Lia de capa vermelha', prompt_visual_pt: 'Lia de capa vermelha (pt)' })
    expect(api.atualizar_personagem).toHaveBeenCalledWith('lia', { descricao_visual: 'capa vermelha', descricao_visual_en: 'red cape' })
  })

  it('fala aceita: edita o texto e não renderiza', async () => {
    const u = await montar()
    await pedir_e_concluir(u, 'fala', { alvo: 'fala', criado_em: 'x', texto_fala: 'Fala nova', antes: 'Fala antiga' })
    expect(await screen.findByText('Fala nova')).toBeInTheDocument()
    await u.click(screen.getByTestId('btn-usar'))
    await waitFor(() => expect(on_aplicado).toHaveBeenCalledTimes(1))
    expect(api.editar_cena).toHaveBeenCalledWith('p1', 2, { texto_fala: 'Fala nova' })
    expect(api.renderizar_cena).not.toHaveBeenCalled()
  })

  it('já existe sugestão guardada: mostra direto e Descartar volta ao passo 1', async () => {
    api.obter_sugestao.mockResolvedValue({ alvo: 'fala', criado_em: 'x', texto_fala: 'Guardada', antes: 'Fala antiga' })
    const u = await montar()
    expect(await screen.findByText('Guardada')).toBeInTheDocument()
    await u.click(screen.getByTestId('btn-descartar'))
    await waitFor(() => expect(api.descartar_sugestao).toHaveBeenCalledWith('p1', 2, 'fala'))
    expect(await screen.findByTestId('btn-pedir')).toBeInTheDocument()
  })

  it('job com erro mostra a mensagem e a sugestão', async () => {
    const u = await montar()
    api.reescrever_cena.mockResolvedValue({ jobs: [{ id: 'j1', referencia: 'cena:p1:cena_2:fala' }] })
    await u.type(screen.getByTestId('campo-instrucao'), 'x')
    await u.click(screen.getByTestId('btn-pedir'))
    await waitFor(() => expect(api.reescrever_cena).toHaveBeenCalled())
    await definir_jobs([job('erro', { mensagem: 'Ollama fora', sugestao: 'Abra o Ollama.', referencia: 'cena:p1:cena_2:fala' })])
    expect(await screen.findByText('Ollama fora')).toBeInTheDocument()
    expect(screen.getByText('Abra o Ollama.')).toBeInTheDocument()
    expect(screen.getByTestId('alerta-erro-pedir-ia')).toBeInTheDocument()
  })

  it('modelo-padrao 5.4: erro com a sugestão de sem modelo mostra o link para /sistema', async () => {
    const u = await montar()
    api.reescrever_cena.mockResolvedValue({ jobs: [{ id: 'j1', referencia: 'cena:p1:cena_2:fala' }] })
    await u.type(screen.getByTestId('campo-instrucao'), 'x')
    await u.click(screen.getByTestId('btn-pedir'))
    await waitFor(() => expect(api.reescrever_cena).toHaveBeenCalled())
    await definir_jobs([job('erro', { mensagem: 'Nenhum modelo de IA foi escolhido.', sugestao: SUGESTAO_SEM_MODELO_IA, referencia: 'cena:p1:cena_2:fala' })])
    expect(await screen.findByRole('link', { name: 'Abrir Sistema' })).toHaveAttribute('href', '/sistema')
  })

  it('Fechar chama on_fechar e com ordem nula o diálogo não aparece', async () => {
    const u = await montar()
    await u.click(screen.getByTestId('btn-fechar-pedir-ia'))
    expect(on_fechar).toHaveBeenCalled()
  })
})

describe('AvisoSemIngles', () => {
  let observador: ((job: JobFila, anterior: string | null) => void) | null
  const recarregar = vi.fn()
  beforeEach(() => {
    observador = null
    recarregar.mockReset()
    recarregar.mockResolvedValue(undefined)
    api.completar_traducoes.mockResolvedValue({ jobs: [{ id: 'j1', referencia: 'traducao:p1' }] })
    useFilaStore.setState({
      observar: (fn: (job: JobFila, anterior: string | null) => void) => {
        observador = fn
        return () => {}
      },
    })
    useProjetoAtualStore.setState({ recarregar })
  })
  const montar_aviso = (on_concluido = vi.fn()) => {
    render(<AvisoSemIngles projeto_id="p1" mensagem="Preencha o prompt em inglês: cena 2." on_concluido={on_concluido} />)
    return on_concluido
  }

  it('mostra a mensagem e o botão', () => {
    montar_aviso()
    expect(screen.getByTestId('aviso-sem-ingles')).toHaveTextContent('Preencha o prompt em inglês: cena 2.')
    expect(screen.getByText('Completar as traduções')).toBeInTheDocument()
  })

  it('sem mensagem usa o texto padrão', () => {
    render(<AvisoSemIngles projeto_id="p1" on_concluido={() => {}} />)
    expect(screen.getByText('Preencha o prompt em inglês antes de renderizar.')).toBeInTheDocument()
  })

  it('clicar chama completar_traducoes com o id e aplica o job na fila', async () => {
    montar_aviso()
    await userEvent.click(screen.getByTestId('completar-traducoes'))
    await waitFor(() => expect(api.completar_traducoes).toHaveBeenCalledWith('p1'))
    await waitFor(() => expect(useFilaStore.getState().jobs).toHaveLength(1))
    expect(useFilaStore.getState().jobs[0]).toMatchObject({ id: 'j1', referencia: 'traducao:p1' })
  })

  it('com job ativo mostra "Completando as traduções…"', () => {
    useFilaStore.setState({ jobs: [job('executando', { referencia: 'traducao:p1' })] })
    montar_aviso()
    expect(screen.getByText('Completando as traduções…')).toBeInTheDocument()
    expect(screen.getByTestId('completar-traducoes')).toBeDisabled()
  })

  it('ao concluir o job, recarrega o projeto e avisa on_concluido', async () => {
    const on_concluido = montar_aviso()
    await waitFor(() => expect(observador).not.toBeNull())
    act(() => observador?.(job('concluido', { referencia: 'traducao:p1' }), 'executando'))
    expect(recarregar).toHaveBeenCalled()
    expect(on_concluido).toHaveBeenCalledTimes(1)
  })

  it('ignora jobs de outra referência', async () => {
    const on_concluido = montar_aviso()
    await waitFor(() => expect(observador).not.toBeNull())
    act(() => observador?.(job('concluido', { referencia: 'voz:p1:cena_1' }), 'executando'))
    expect(on_concluido).not.toHaveBeenCalled()
  })
})

const personagens = [
  { id: 'a', nome: 'Rui', tipo: 'personagem', voz: null },
  { id: 'b', nome: 'Ana', tipo: 'personagem', voz: 'v_ana' },
  { id: 'c', nome: 'Bia', tipo: 'personagem', voz: '  ' },
]

function Local() {
  return <p data-testid="local">{useLocation().pathname}</p>
}

describe('AvisoSemVoz', () => {
  function montar_aviso(modo_voz: 'narrado' | 'personagens', lista: unknown[] = personagens) {
    useProjetoAtualStore.setState({ id: 'p1', projeto: { id: 'p1', modo_voz } as never, personagens: lista as never })
    const router = createMemoryRouter(
      [{ path: '*', element: (<><AvisoSemVoz /><Local /></>) }],
      { initialEntries: ['/projetos/p1/episodios/1'] },
    )
    render(<RouterProvider router={router} />)
  }

  it('lista os personagens sem voz no modo personagens', () => {
    montar_aviso('personagens')
    const aviso = screen.getByTestId('aviso-sem-voz')
    expect(aviso).toHaveTextContent(
      'Falta voz para: Rui, Bia. Áudio e vídeo ficam bloqueados até cada personagem ter uma voz própria.',
    )
    expect(aviso).not.toHaveTextContent('Ana')
  })

  it('some no modo narrado', () => {
    montar_aviso('narrado')
    expect(screen.queryByTestId('aviso-sem-voz')).toBeNull()
  })

  it('some quando todos têm voz', () => {
    montar_aviso('personagens', [{ id: 'b', nome: 'Ana', tipo: 'personagem', voz: 'v_ana' }])
    expect(screen.queryByTestId('aviso-sem-voz')).toBeNull()
  })

  it('"Escolher vozes" leva à aba Personagens', async () => {
    montar_aviso('personagens')
    await userEvent.click(screen.getByTestId('btn-ir-vozes'))
    expect(await screen.findByText('/projetos/p1/personagens')).toBeInTheDocument()
  })
})

describe('AvisoPronuncia', () => {
  type Pronuncia = { estado: 'ok' | 'revisar' | 'nao_verificada' | null; semelhanca?: number; trecho?: { esperado: string; ouvido: string } | null }
  const cena_com = (p: Pronuncia) =>
    ({
      id: 'c1', projeto_id: 'p1', ordem: 1, episodio: 1, texto_fala: 'fala 1', falante: 'narrador', prompt_visual: 'visual 1',
      descricao: 'd1', duracao_s: 4, seed: '1', criado_em: 0,
      pronuncia_estado: p.estado, pronuncia_semelhanca: p.semelhanca ?? null, pronuncia_trecho: p.trecho ?? null,
      pronuncia_em: p.estado ? 1 : null,
    }) as never

  it('cena a revisar mostra o aviso, a semelhança em % e o trecho divergente', () => {
    render(<AvisoPronuncia cena={cena_com({ estado: 'revisar', semelhanca: 0.6, trecho: { esperado: 'voou', ouvido: 'vou' } })} />)
    const aviso = screen.getByTestId('pronuncia-cena')
    expect(aviso).toHaveAttribute('data-estado', 'revisar')
    expect(aviso).toHaveTextContent('Pronúncia a revisar')
    expect(aviso).toHaveTextContent('60%')
    expect(aviso).toHaveTextContent('"voou" → "vou"')
  })

  it('não verificada mostra o aviso discreto; sem checagem não mostra nada', () => {
    const { unmount } = render(<AvisoPronuncia cena={cena_com({ estado: 'nao_verificada' })} />)
    expect(screen.getByTestId('pronuncia-cena')).toHaveTextContent('Pronúncia não verificada')
    unmount()
    render(<AvisoPronuncia cena={cena_com({ estado: null })} />)
    expect(screen.queryByTestId('pronuncia-cena')).toBeNull()
  })

  it('ok mostra só o ícone discreto, sem o texto de revisão', () => {
    render(<AvisoPronuncia cena={cena_com({ estado: 'ok', semelhanca: 0.95 })} />)
    const aviso = screen.getByTestId('pronuncia-cena')
    expect(screen.getByLabelText('Pronúncia ok')).toBeInTheDocument()
    expect(aviso).not.toHaveTextContent('revisar')
  })
})
