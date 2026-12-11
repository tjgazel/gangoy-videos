// frontend-react · 6.3 · Aba Plano, PlanoRoteiro, ListaFatos e DialogoReplanejar
// (porte de testes/ui/aba_plano.test.ts, plano_roteiro.test.ts e lista_fatos.test.ts).
import { createRef, type ReactElement } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SUGESTAO_SEM_MODELO_IA } from '@compartilhado/contratos/modelo_ia'

const api = vi.hoisted(() => ({
  gerar_enredo: vi.fn(),
  listar_episodios: vi.fn(),
  aprovar_plano: vi.fn(),
  salvar_plano: vi.fn(),
  replanejar_plano: vi.fn(),
  listar_fatos: vi.fn(),
  salvar_fatos: vi.fn(),
  juntar_fatos: vi.fn(),
  extrair_fatos: vi.fn(),
  atualizar_projeto: vi.fn(),
  cancelar_job: vi.fn(),
}))
vi.mock('@/api', async (original) => ({ ...(await original<typeof import('@/api')>()), ...api }))

// Stub da lista de fatos só para a aba (a lista de verdade tem teste próprio mais abaixo).
const stub = vi.hoisted(() => ({
  props: null as null | { projeto_id: string; on_alterado: (r: unknown) => void; on_nivel: (n: string) => void },
  recarregar: vi.fn(),
  usar_stub: false,
}))
vi.mock('@/componentes/serie/lista_fatos', async (original) => {
  const real = await original<typeof import('@/componentes/serie/lista_fatos')>()
  const React = await import('react')
  function ListaFatosStub(props: React.ComponentProps<typeof real.ListaFatos>) {
    stub.props = props as never
    React.useImperativeHandle(props.ref, () => ({ recarregar: stub.recarregar }))
    return React.createElement('div', { 'data-testid': 'lista-fatos-stub' })
  }
  return { ...real, ListaFatos: (p: React.ComponentProps<typeof real.ListaFatos>) => (stub.usar_stub ? ListaFatosStub(p) : real.ListaFatos(p)) }
})

import AbaPlano from '@/telas/projeto/aba_plano'
import { PlanoRoteiro, type PlanoRoteiroRef } from '@/componentes/serie/plano_roteiro'
import { ListaFatos, type ListaFatosRef } from '@/componentes/serie/lista_fatos'
import { estado_inicial_fila, reiniciar_fila, useFilaStore } from '@/stores/fila'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'
import type { EpisodioApi, FatoDocumento, PlanoEdicao, RespostaFatos } from '@/api'

let erro_console: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erro_console = vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.values(api).forEach((f) => f.mockReset())
  stub.props = null
  stub.recarregar.mockReset()
  stub.usar_stub = false
  reiniciar_fila()
  reiniciar_projeto_atual()
})
afterEach(() => {
  expect(erro_console).not.toHaveBeenCalled()
  erro_console.mockRestore()
  useFilaStore.setState(estado_inicial_fila, true)
})

const assentar = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
function sem_vazamento(c: HTMLElement) {
  expect(c.textContent).not.toContain('title=')
  expect(c.textContent).not.toContain('data-testid=')
}
function definir(el: HTMLElement, valor: string) {
  fireEvent.change(el, { target: { value: valor } })
}

function job(status: string, extra: object = {}) {
  return {
    id: 'j1', nome: 'gerar_enredo', gpu: null, prioridade: 'interativo', status, mensagem: null, sugestao: null,
    referencia: 'enredo:p1:final', progresso: 0, etapa: null, cancelado_em: null, criado_em: 1, ...extra,
  } as never
}
const por_jobs = (...jobs: unknown[]) => act(() => { useFilaStore.setState({ jobs: jobs as never }) })

const base = { concluido: false, memoria: null, final: { existe: true, desatualizado: false }, momentos: ['a'], duracao_s: 10 }
const ep = (numero: number, extra: object = {}) =>
  ({ ...base, numero, titulo: `Ep ${numero}`, resumo: 'r', cenas: 3, estado: 'pronto', concluido: true, ...extra }) as unknown as EpisodioApi
const pendente = (numero: number) => ep(numero, { cenas: 0, estado: 'pendente', concluido: false })

// ---------------------------------------------------------------- aba_plano
async function montar_aba(episodios: EpisodioApi[] = [], aprovado = true, enredo: string | null = 'Era uma vez.', extra: object = {}) {
  api.listar_episodios.mockReset().mockResolvedValue({ plano_aprovado: aprovado, episodios })
  const recarregar = vi.fn().mockResolvedValue(undefined)
  useProjetoAtualStore.setState({ id: 'p1', projeto: { id: 'p1', titulo: 'Lenda', enredo, ...extra } as never, recarregar })
  const router = createMemoryRouter(
    [
      { path: '/projetos/:id/plano', element: <AbaPlano /> },
      { path: '/projetos/:id/episodios', element: <div data-testid="pagina-episodios" /> },
      { path: '/outra', element: <div data-testid="outra" /> },
    ],
    { initialEntries: ['/projetos/p1/plano'] },
  )
  const r = render(<RouterProvider router={router} />)
  await assentar()
  return { ...r, router, recarregar }
}

describe('aba_plano', () => {
  it('não traz ideia, lista de episódios, concluir nem memória', async () => {
    await montar_aba([ep(1), pendente(2)])
    expect(screen.getByTestId('plano-roteiro')).toBeInTheDocument()
    for (const t of ['secao-lore', 'lista-episodios', 'cartao-enredo', 'episodio-1']) {
      expect(screen.queryByTestId(t)).toBeNull()
    }
  })

  it('job executando mostra o progresso e desabilita gerar; ao concluir recarrega', async () => {
    const { recarregar } = await montar_aba([pendente(1)], false)
    await por_jobs(job('executando', { progresso: 40, etapa: 'Escrevendo cenas' }))
    expect(screen.getByTestId('progresso-percentual')).toHaveTextContent('40')
    expect(screen.getByTestId('btn-gerar-enredo')).toBeDisabled()
    await por_jobs(job('concluido', { progresso: 100 }))
    await assentar()
    expect(recarregar).toHaveBeenCalledTimes(1)
  })

  it('cancelar o job de enredo chama a fila', async () => {
    api.cancelar_job.mockResolvedValue(job('interrompido', { cancelado_em: 5 }))
    await montar_aba([pendente(1)], false)
    await por_jobs(job('executando', { progresso: 10 }))
    await userEvent.click(screen.getByTestId('progresso-cancelar'))
    expect(api.cancelar_job).toHaveBeenCalledWith('j1')
  })

  it('editar e salvar: salvar_plano recebe o título novo e a lista é atualizada', async () => {
    const { recarregar } = await montar_aba([pendente(1)], false)
    api.salvar_plano.mockResolvedValue({ plano_aprovado: false, episodios: [{ ...pendente(1), titulo: 'Novo' }] })
    const titulo = screen.getByTestId('plano-titulo-1')
    await userEvent.clear(titulo)
    await userEvent.type(titulo, 'Novo')
    await userEvent.click(screen.getByTestId('plano-salvar'))
    await assentar()
    expect(api.salvar_plano.mock.calls[0][0]).toBe('p1')
    expect(api.salvar_plano.mock.calls[0][1].episodios[0].titulo).toBe('Novo')
    expect(recarregar).toHaveBeenCalled()
    expect(screen.getByTestId('plano-titulo-1')).toHaveValue('Novo')
  })

  it('acrescentar e remover: salva a lista renumerada', async () => {
    await montar_aba([pendente(1), pendente(2)], false)
    api.salvar_plano.mockResolvedValue({ plano_aprovado: false, episodios: [pendente(1)] })
    await userEvent.click(screen.getByTestId('plano-acrescentar'))
    await userEvent.type(screen.getByTestId('plano-titulo-3'), 'Epílogo')
    await userEvent.type(screen.getByTestId('plano-resumo-3'), 'Depois de tudo.')
    await userEvent.type(screen.getByTestId('plano-momentos-3'), 'Cena A')
    await userEvent.click(screen.getByTestId('plano-remover-1'))
    await userEvent.click(screen.getByTestId('plano-salvar'))
    await assentar()
    const eps = api.salvar_plano.mock.calls[0][1].episodios as Array<{ numero: number; titulo: string }>
    expect(eps.map((e) => e.numero)).toEqual([1, 2])
    expect(eps.map((e) => e.titulo)).toEqual(['Ep 2', 'Epílogo'])
  })

  it('acrescentar depois da aprovação: só os episódios sem cenas têm Remover', async () => {
    await montar_aba([ep(1), pendente(2), pendente(3)], true)
    expect(screen.queryByTestId('aviso-aprovar-plano')).toBeNull()
    expect(screen.queryByTestId('btn-aprovar-plano')).toBeNull()
    expect(screen.getByTestId('plano-acrescentar')).toBeInTheDocument()
    expect(screen.queryByTestId('plano-remover-1')).toBeNull()
    expect(screen.getByTestId('plano-remover-2')).toBeInTheDocument()
  })

  it('aprovar: mostra o aviso, aprova e navega para os episódios', async () => {
    const { router } = await montar_aba([pendente(1), pendente(2)], false)
    api.aprovar_plano.mockResolvedValue({ jobs: [] })
    expect(screen.getByTestId('aviso-aprovar-plano')).toHaveTextContent('Revise o plano e aprove para gerar o pacote do episódio 1 (título, promessa e capa).')
    await userEvent.click(screen.getByTestId('btn-aprovar-plano'))
    await assentar()
    expect(api.aprovar_plano).toHaveBeenCalledWith('p1')
    expect(api.salvar_plano).not.toHaveBeenCalled()
    expect(router.state.location.pathname).toBe('/projetos/p1/episodios')
  })

  it('aprovar com edições não salvas salva antes de aprovar', async () => {
    const { router } = await montar_aba([pendente(1)], false)
    const ordem: string[] = []
    api.salvar_plano.mockImplementation(async () => { ordem.push('salvar'); return { plano_aprovado: false, episodios: [pendente(1)] } })
    api.aprovar_plano.mockImplementation(async () => { ordem.push('aprovar'); return { jobs: [] } })
    const titulo = screen.getByTestId('plano-titulo-1')
    await userEvent.clear(titulo)
    await userEvent.type(titulo, 'Outro')
    await userEvent.click(screen.getByTestId('btn-aprovar-plano'))
    await assentar()
    expect(ordem).toEqual(['salvar', 'aprovar'])
    expect(router.state.location.pathname).toBe('/projetos/p1/episodios')
  })

  it('sair com edições não salvas pede confirmação (Ficar mantém a tela)', async () => {
    const { router } = await montar_aba([pendente(1)], false)
    const titulo = screen.getByTestId('plano-titulo-1')
    await userEvent.clear(titulo)
    await userEvent.type(titulo, 'Outro')
    void router.navigate('/outra')
    expect(await screen.findByText('Há edições não salvas no plano. Sair sem salvar?')).toBeInTheDocument()
    await userEvent.click(screen.getByTestId('ficar'))
    await assentar()
    expect(router.state.location.pathname).toBe('/projetos/p1/plano')
    void router.navigate('/outra')
    const sair = await screen.findByRole('button', { name: 'Sair sem salvar' })
    await userEvent.click(sair)
    await assentar()
    await screen.findByTestId('outra')
    expect(router.state.location.pathname).toBe('/outra')
  })

  it('ajuste com instrução: o diálogo manda a instrução (sem espaços nas pontas) para a API', async () => {
    api.gerar_enredo.mockResolvedValue({ jobs: [] })
    await montar_aba([ep(1)])
    const botao = screen.getByTestId('btn-gerar-enredo')
    expect(botao).toHaveTextContent('Gerar o plano de novo')
    await userEvent.click(botao)
    expect(api.gerar_enredo).not.toHaveBeenCalled()
    expect(screen.getByTestId('dialogo-gerar-plano')).toHaveTextContent('O plano atual e as cenas serão substituídos.')
    await userEvent.type(screen.getByTestId('campo-instrucao'), '  Menos episódios ')
    await userEvent.click(screen.getByTestId('confirmar-gerar-plano'))
    await assentar()
    expect(api.gerar_enredo).toHaveBeenCalledWith('p1', 'Menos episódios')
  })

  describe('Replanejar', () => {
    it('com instrução: botão visível, escreve e confirma', async () => {
      api.replanejar_plano.mockResolvedValue({ jobs: [] })
      await montar_aba([ep(1), pendente(2), pendente(3)])
      await userEvent.click(screen.getByTestId('btn-replanejar'))
      await userEvent.type(screen.getByTestId('campo-replanejar'), ' a Lia vai embora ')
      await userEvent.click(screen.getByTestId('confirmar-replanejar'))
      await assentar()
      expect(api.replanejar_plano).toHaveBeenCalledWith('p1', 'a Lia vai embora')
    })

    it('sem botão com documento', async () => {
      await montar_aba([ep(1, { paginas: '1–3' }), pendente(2)])
      expect(screen.queryByTestId('btn-replanejar')).toBeNull()
    })

    it('sem botão com episódio gerado não concluído', async () => {
      await montar_aba([ep(1), ep(2, { concluido: false }), pendente(3)])
      expect(screen.queryByTestId('btn-replanejar')).toBeNull()
    })

    it('sem botão com job de enredo ativo', async () => {
      await montar_aba([ep(1), pendente(2)])
      expect(screen.getByTestId('btn-replanejar')).toBeInTheDocument()
      await por_jobs(job('executando', { referencia: 'enredo:p1:replanejar' }))
      expect(screen.queryByTestId('btn-replanejar')).toBeNull()
    })
  })

  it('job com erro mostra a sugestão e Gerar de novo', async () => {
    api.gerar_enredo.mockResolvedValue({ jobs: [] })
    await montar_aba([], false, null)
    await por_jobs(job('erro', { mensagem: 'Ollama fora', sugestao: 'Abra o Ollama.' }))
    const alerta = screen.getByTestId('alerta-erro-geracao')
    expect(alerta).toHaveTextContent('Ollama fora')
    expect(alerta).toHaveTextContent('Abra o Ollama.')
    const botao = screen.getByTestId('btn-gerar-enredo')
    expect(botao).toHaveTextContent('Gerar de novo')
    await userEvent.click(botao)
    await assentar()
    expect(api.gerar_enredo).toHaveBeenCalledWith('p1')
  })

  it('falha ao enfileirar (ErroApi) mostra mensagem e sugestão', async () => {
    api.gerar_enredo.mockRejectedValue(Object.assign(new Error('Ollama fora'), { sugestao: 'Abra o Ollama.' }))
    const { recarregar, container } = await montar_aba([], false, null)
    await userEvent.click(screen.getByTestId('btn-gerar-enredo'))
    await assentar()
    const alerta = screen.getByTestId('alerta-erro-geracao')
    expect(alerta).toHaveTextContent('Ollama fora')
    expect(alerta).toHaveTextContent('Abra o Ollama.')
    expect(recarregar).not.toHaveBeenCalled()
    sem_vazamento(container)
  })
})

// resumo-fiel-documento · 4.2 · Fatos do documento na aba Plano (modo resumo).
describe('aba_plano · modo resumo', () => {
  const fato = { id: 'f1', ordem: 1, texto: 'x', pagina: 1, importancia: 'essencial', personagens: [], selecionado: true, episodio: null, travado: false }
  const resposta = (n: number) => ({
    nivel: 'equilibrado',
    fatos: n ? [fato] : [],
    estimativa: { fatos: n, minutos: n * 2, episodios: n ? 1 : 0, fatos_por_episodio: n },
  })

  async function montar_resumo(fatos: number, extra: object = {}) {
    stub.usar_stub = true
    api.listar_fatos.mockResolvedValue(resposta(fatos))
    api.extrair_fatos.mockResolvedValue({ jobs: [{ id: 'jf', referencia: 'fatos:p1' }] })
    api.atualizar_projeto.mockResolvedValue({})
    api.gerar_enredo.mockResolvedValue({})
    return montar_aba([], false, null, { modo_documento: 'resumo', documento_nome: 'livro.pdf', ...extra })
  }
  const job_fatos = (status: string, progresso: number) =>
    job(status, { id: 'jf', nome: 'extrair_fatos', referencia: 'fatos:p1', progresso })

  it('sem fatos: mostra Extrair fatos, chama a API e acompanha o job até recarregar a lista', async () => {
    await montar_resumo(0)
    expect(screen.queryByTestId('btn-gerar-enredo')).toBeNull()
    expect(screen.queryByTestId('lista-fatos-stub')).toBeNull()
    await userEvent.click(screen.getByTestId('btn-extrair-fatos'))
    await assentar()
    expect(api.extrair_fatos).toHaveBeenCalledWith('p1')
    await por_jobs(job_fatos('executando', 30))
    expect(screen.getByTestId('progresso-percentual')).toHaveTextContent('30')
    api.listar_fatos.mockResolvedValue(resposta(1))
    await por_jobs(job_fatos('concluido', 100))
    await assentar()
    expect(api.listar_fatos).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('lista-fatos-stub')).toBeInTheDocument()
  })

  it('com fatos: mostra a lista e Gerar episódios habilitado, que gera o plano', async () => {
    await montar_resumo(1)
    expect(screen.getByTestId('lista-fatos-stub')).toBeInTheDocument()
    const btn = screen.getByTestId('btn-gerar-episodios')
    expect(btn).toBeEnabled()
    await userEvent.click(btn)
    await assentar()
    expect(api.gerar_enredo).toHaveBeenCalledWith('p1')
  })

  it('Gerar episódios desabilitado sem fatos marcados', async () => {
    await montar_resumo(1)
    act(() => stub.props!.on_alterado({ ...resposta(1), estimativa: { fatos: 0, minutos: 0, episodios: 0, fatos_por_episodio: 0 } }))
    expect(screen.getByTestId('btn-gerar-episodios')).toBeDisabled()
  })

  it('Extrair de novo pede confirmação antes de chamar a API', async () => {
    await montar_resumo(1)
    await userEvent.click(screen.getByTestId('btn-extrair-de-novo'))
    expect(api.extrair_fatos).not.toHaveBeenCalled()
    expect(screen.getByTestId('dialogo-extrair-de-novo')).toHaveTextContent('Os fatos não usados em episódios serão substituídos.')
    await userEvent.click(screen.getByTestId('confirmar-extrair-de-novo'))
    await assentar()
    expect(api.extrair_fatos).toHaveBeenCalledWith('p1')
  })

  it('trocar o nível salva nivel_resumo e recarrega a lista', async () => {
    await montar_resumo(1)
    await act(async () => { stub.props!.on_nivel('detalhado') })
    await assentar()
    // O PUT valida o projeto inteiro: o corpo leva os campos obrigatórios junto com o nível novo.
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ titulo: 'Lenda', nivel_resumo: 'detalhado' }))
    expect(Object.keys(api.atualizar_projeto.mock.calls[0][1])).toEqual(expect.arrayContaining(['resolucao', 'modo_documento']))
    expect(stub.recarregar).toHaveBeenCalled()
  })

  it('modo integral mantém o fluxo antigo', async () => {
    await montar_resumo(1, { modo_documento: 'integral' })
    expect(screen.getByTestId('btn-gerar-enredo')).toBeInTheDocument()
    expect(screen.queryByTestId('btn-extrair-fatos')).toBeNull()
    expect(screen.queryByTestId('lista-fatos-stub')).toBeNull()
    expect(api.listar_fatos).not.toHaveBeenCalled()
  })

  it('modo resumo sem documento mantém o fluxo antigo', async () => {
    await montar_resumo(1, { documento_nome: null })
    expect(screen.getByTestId('btn-gerar-enredo')).toBeInTheDocument()
    expect(screen.queryByTestId('lista-fatos-stub')).toBeNull()
  })
})

// ------------------------------------------------------------ plano_roteiro
describe('plano_roteiro', () => {
  const episodios = [
    { numero: 1, titulo: 'Começo', resumo: 'O herói parte.', cenas: 0, duracao_s: 0, estado: 'pendente', momentos: ['Sai de casa', 'Cruza a ponte'] },
    { numero: 2, titulo: 'Fim', resumo: 'A volta.', cenas: 0, duracao_s: 0, estado: 'pendente', momentos: ['Retorna'] },
  ] as unknown as EpisodioApi[]

  function montar(extra: Partial<React.ComponentProps<typeof PlanoRoteiro>> = {}) {
    const on_salvar = vi.fn<(p: PlanoEdicao) => void>()
    const on_alterado = vi.fn<(v: boolean) => void>()
    const ref = createRef<PlanoRoteiroRef>()
    const r = render(
      <PlanoRoteiro ref={ref} enredo="Era uma vez." episodios={episodios} com_documento={false} aprovado={false}
        on_salvar={on_salvar} on_alterado={on_alterado} {...extra} />,
    )
    return { ...r, on_salvar, on_alterado, ref }
  }

  it('editar e salvar: emite `salvar` com o enredo e o título novos', async () => {
    const { on_salvar } = montar()
    const enredo = screen.getByTestId('plano-enredo')
    await userEvent.clear(enredo)
    await userEvent.type(enredo, 'Outra história.')
    const titulo = screen.getByTestId('plano-titulo-2')
    await userEvent.clear(titulo)
    await userEvent.type(titulo, 'Desfecho')
    await userEvent.click(screen.getByTestId('plano-salvar'))
    const emitido = on_salvar.mock.calls[0][0]
    expect(emitido.enredo).toBe('Outra história.')
    expect(emitido.episodios).toHaveLength(2)
    expect(emitido.episodios[1]).toMatchObject({ numero: 2, titulo: 'Desfecho', resumo: 'A volta.', momentos: ['Retorna'] })
  })

  it('acrescentar e remover: renumera de 1 a N', async () => {
    const { on_salvar } = montar()
    await userEvent.click(screen.getByTestId('plano-acrescentar'))
    await userEvent.type(screen.getByTestId('plano-titulo-3'), 'Epílogo')
    await userEvent.type(screen.getByTestId('plano-resumo-3'), 'Depois de tudo.')
    definir(screen.getByTestId('plano-momentos-3'), 'Cena A\n\n  Cena B  \n')
    await userEvent.click(screen.getByTestId('plano-remover-1'))
    await userEvent.click(screen.getByTestId('plano-salvar'))
    const emitido = on_salvar.mock.calls[0][0] as { episodios: Array<{ numero: number; titulo: string; momentos: string[] }> }
    expect(emitido.episodios.map((e) => e.numero)).toEqual([1, 2])
    expect(emitido.episodios.map((e) => e.titulo)).toEqual(['Fim', 'Epílogo'])
    expect(emitido.episodios[1].momentos).toEqual(['Cena A', 'Cena B'])
  })

  it('indicador de edições não salvas', async () => {
    const { on_alterado, ref, container } = montar()
    expect(ref.current!.tem_alteracoes()).toBe(false)
    expect(container).not.toHaveTextContent('Edições não salvas')
    const titulo = screen.getByTestId('plano-titulo-1')
    await userEvent.clear(titulo)
    await userEvent.type(titulo, 'Novo')
    expect(ref.current!.tem_alteracoes()).toBe(true)
    expect(container).toHaveTextContent('Edições não salvas')
    expect(on_alterado).toHaveBeenLastCalledWith(true)
    expect(ref.current!.obter_plano()?.episodios[0].titulo).toBe('Novo')
    sem_vazamento(container)
  })

  it('com documento: sem acrescentar, remover nem momentos; `salvar` sem momentos', async () => {
    const { on_salvar, container } = montar({ com_documento: true })
    expect(container).not.toHaveTextContent('Acrescentar episódio')
    expect(container).not.toHaveTextContent('Remover')
    expect(screen.queryByTestId('plano-momentos-1')).toBeNull()
    const titulo = screen.getByTestId('plano-titulo-1')
    await userEvent.clear(titulo)
    await userEvent.type(titulo, 'Novo')
    await userEvent.click(screen.getByTestId('plano-salvar'))
    const emitido = on_salvar.mock.calls[0][0]
    expect(emitido.episodios[0]).not.toHaveProperty('momentos')
    expect(emitido.episodios[0].titulo).toBe('Novo')
  })

  it('Acrescentar depois da aprovação: só os episódios sem cenas têm Remover', () => {
    const eps = [
      { ...episodios[0], cenas: 4, estado: 'pronto' },
      { ...episodios[1], numero: 2 },
      { ...episodios[1], numero: 3, titulo: 'Extra' },
    ] as unknown as EpisodioApi[]
    const { container } = montar({ aprovado: true, episodios: eps })
    expect(screen.queryByTestId('plano-remover-1')).toBeNull()
    expect(screen.getByTestId('plano-remover-2')).toBeInTheDocument()
    expect(screen.getByTestId('plano-remover-3')).toBeInTheDocument()
    expect(container).toHaveTextContent('Acrescentar episódio')
    expect(screen.getByTestId('plano-momentos-1')).toBeInTheDocument()
  })
})

// --------------------------------------------------------- dialogo_replanejar
describe('dialogo_replanejar', () => {
  it('cancelar não confirma; confirmar entrega o texto aparado (ou undefined)', async () => {
    const { DialogoReplanejar } = await import('@/componentes/serie/dialogo_replanejar')
    const on_confirmar = vi.fn()
    const on_abrir_mudou = vi.fn()
    render(<DialogoReplanejar aberto on_abrir_mudou={on_abrir_mudou} on_confirmar={on_confirmar} />)
    expect(screen.getByTestId('dialogo-replanejar')).toHaveTextContent('Os episódios ainda não gerados serão substituídos pelo plano novo.')
    await userEvent.click(screen.getByTestId('cancelar-replanejar'))
    expect(on_abrir_mudou).toHaveBeenLastCalledWith(false)
    expect(on_confirmar).not.toHaveBeenCalled()
    await userEvent.click(screen.getByTestId('confirmar-replanejar'))
    expect(on_confirmar).toHaveBeenCalledWith(undefined)
  })
})

// ------------------------------------------------------------- lista_fatos
describe('lista_fatos', () => {
  function fato(n: number, extra: Partial<FatoDocumento> = {}): FatoDocumento {
    return { id: `f${n}`, ordem: n, texto: `Fato número ${n}`, pagina: n, importancia: 'essencial', personagens: [], selecionado: true, episodio: null, travado: false, ...extra }
  }
  const resposta = (fatos: FatoDocumento[]): RespostaFatos => ({
    nivel: 'equilibrado', fatos, estimativa: { fatos: 30, minutos: 12.5, episodios: 3, fatos_por_episodio: 10 },
  })

  beforeEach(() => {
    api.listar_fatos.mockResolvedValue(resposta([fato(1), fato(2), fato(3)]))
    api.salvar_fatos.mockImplementation(async () => resposta([fato(1), fato(2), fato(3)]))
    api.juntar_fatos.mockImplementation(async () => resposta([fato(1), fato(3)]))
  })

  async function montar_lista(): Promise<{ on_alterado: ReturnType<typeof vi.fn>; on_nivel: ReturnType<typeof vi.fn>; ref: React.RefObject<ListaFatosRef | null>; container: HTMLElement }> {
    const on_alterado = vi.fn()
    const on_nivel = vi.fn()
    const ref = createRef<ListaFatosRef>()
    const el: ReactElement = <ListaFatos ref={ref} projeto_id="p1" on_alterado={on_alterado} on_nivel={on_nivel} />
    const { container } = render(<MemoryRouter>{el}</MemoryRouter>)
    await assentar()
    return { on_alterado, on_nivel, ref, container }
  }

  it('carrega e mostra a estimativa em pt-BR', async () => {
    const { container } = await montar_lista()
    expect(api.listar_fatos).toHaveBeenCalledWith('p1')
    expect(screen.getByTestId('estimativa-fatos')).toHaveTextContent('30 fatos ≈ 3 episódios (12,5 min)')
    expect(screen.getAllByTestId('fato')).toHaveLength(3)
    expect(container).toHaveTextContent('p. 2')
    sem_vazamento(container)
  })

  it('desmarcar envia a lista inteira com selecionado falso e emite alterado', async () => {
    const { on_alterado } = await montar_lista()
    await userEvent.click(screen.getAllByTestId('marcar-fato')[1])
    await assentar()
    expect(api.salvar_fatos).toHaveBeenCalledWith('p1', [
      { id: 'f1', selecionado: true },
      { id: 'f2', selecionado: false },
      { id: 'f3', selecionado: true },
    ])
    expect(on_alterado).toHaveBeenCalledTimes(1)
  })

  it('descer o primeiro fato troca a ordem enviada', async () => {
    await montar_lista()
    await userEvent.click(screen.getAllByTestId('descer-fato')[0])
    await assentar()
    expect(api.salvar_fatos).toHaveBeenCalledWith('p1', [
      { id: 'f2', selecionado: true },
      { id: 'f1', selecionado: true },
      { id: 'f3', selecionado: true },
    ])
  })

  it('juntar chama juntar_fatos com o fato e o próximo', async () => {
    const { on_alterado } = await montar_lista()
    await userEvent.click(screen.getAllByTestId('juntar-fato')[0])
    await assentar()
    expect(api.juntar_fatos).toHaveBeenCalledWith('p1', 'f1', 'f2')
    expect(screen.getAllByTestId('fato')).toHaveLength(2)
    expect(on_alterado).toHaveBeenCalledTimes(1)
  })

  it('fato travado não tem setas nem juntar e mostra o episódio', async () => {
    api.listar_fatos.mockResolvedValue(resposta([fato(1, { travado: true, episodio: 1 }), fato(2)]))
    await montar_lista()
    const [primeiro, segundo] = screen.getAllByTestId('fato')
    expect(within(primeiro).queryByTestId('subir-fato')).toBeNull()
    expect(within(primeiro).queryByTestId('descer-fato')).toBeNull()
    expect(within(primeiro).queryByTestId('juntar-fato')).toBeNull()
    expect(within(primeiro).getByTestId('marcar-fato')).toBeDisabled()
    expect(within(primeiro).getByTestId('fato-travado')).toHaveTextContent('no episódio 1')
    // O último não tem próximo: sem juntar.
    expect(within(segundo).queryByTestId('juntar-fato')).toBeNull()
  })

  it('mostra o erro da API', async () => {
    api.salvar_fatos.mockRejectedValue(new Error('Falhou ao salvar.'))
    await montar_lista()
    await userEvent.click(screen.getAllByTestId('descer-fato')[0])
    await assentar()
    expect(screen.getByTestId('erro-fatos')).toHaveTextContent('Falhou ao salvar.')
  })

  it('modelo-padrao 5.4: erro com a sugestão de sem modelo mostra o link para /sistema', async () => {
    api.salvar_fatos.mockRejectedValue(Object.assign(new Error('Nenhum modelo de IA foi escolhido.'), { sugestao: SUGESTAO_SEM_MODELO_IA }))
    await montar_lista()
    await userEvent.click(screen.getAllByTestId('descer-fato')[0])
    await assentar()
    expect(within(screen.getByTestId('erro-fatos')).getByRole('link', { name: 'Abrir Sistema' })).toHaveAttribute('href', '/sistema')
  })

  it('trocar o nível emite nivel com o novo valor', async () => {
    const { on_nivel } = await montar_lista()
    const grupo = screen.getByTestId('nivel-fatos')
    await userEvent.click(grupo.querySelector('[data-valor="detalhado"]')!)
    expect(on_nivel).toHaveBeenCalledWith('detalhado')
  })

  it('recarregar (via ref) busca a lista de novo', async () => {
    const { ref } = await montar_lista()
    await act(async () => { await ref.current!.recarregar() })
    expect(api.listar_fatos).toHaveBeenCalledTimes(2)
  })
})

