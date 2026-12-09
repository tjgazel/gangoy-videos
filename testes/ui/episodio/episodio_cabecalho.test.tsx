// frontend-react · 6.7 · Episódio, parte 1: CabecalhoEpisodio, DadosEpisodio e MemoriaEpisodio.
// Reproduz testes/ui/cabecalho_episodio.test.ts, dados_episodio.test.ts e memoria_episodio.test.ts.
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  gerar_pendente_episodio: vi.fn(),
  gerar_episodio: vi.fn(),
  completar_traducoes: vi.fn(),
  obter_previa_episodio: vi.fn(),
  listar_vozes: vi.fn(),
  uso_vozes: vi.fn(),
  atualizar_projeto: vi.fn(),
  atualizar_voz_personagem: vi.fn(),
  excluir_voz_local: vi.fn(),
  concluir_episodio: vi.fn(),
  reabrir_episodio: vi.fn(),
  salvar_memoria: vi.fn(),
  url_api_midia: (c: string) => c,
}))
vi.mock('@/api', () => api)

import { CabecalhoEpisodio } from '@/componentes/episodio/cabecalho_episodio'
import { DadosEpisodio } from '@/componentes/episodio/dados_episodio'
import { MemoriaEpisodio } from '@/componentes/episodio/memoria_episodio'
import { reiniciar_fila, useFilaStore } from '@/stores/fila'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'

let erro_console: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erro_console = vi.spyOn(console, 'error').mockImplementation(() => {})
  reiniciar_fila()
  reiniciar_projeto_atual()
  for (const f of Object.values(api)) if (typeof f === 'function' && 'mockReset' in f) (f as ReturnType<typeof vi.fn>).mockReset()
  api.gerar_pendente_episodio.mockResolvedValue({ jobs: [{ id: 'j1', referencia: 'midia:p1:1' }] })
  api.gerar_episodio.mockResolvedValue({ jobs: [] })
  api.completar_traducoes.mockResolvedValue({ jobs: [] })
  api.obter_previa_episodio.mockResolvedValue({ cenas: [] })
  api.listar_vozes.mockResolvedValue([])
  api.uso_vozes.mockResolvedValue([])
})
afterEach(() => {
  expect(erro_console.mock.calls.map((c: unknown[]) => String(c[0]).slice(0, 200))).toEqual([])
  expect(document.body.textContent).not.toMatch(/title=|data-testid=/)
  erro_console.mockRestore()
})

// Monta o elemento numa rota própria, devolvendo o roteador para conferir a navegação.
function montar_na_rota(el: ReactElement) {
  const router = createMemoryRouter([{ path: '/projetos/:id/episodios/:n', element: el }], { initialEntries: ['/projetos/p1/episodios/1'] })
  render(<RouterProvider router={router} />)
  return router
}

const episodio = (numero: number, extra: Record<string, unknown> = {}) => ({
  numero, titulo: `Título ${numero}`, resumo: 'Resumo do episódio', cenas: 3, duracao_s: 30, estado: 'pronto',
  momentos: ['Momento A'], concluido: false, memoria: null, final: { existe: false, desatualizado: false }, ...extra,
})
const progresso = { cenas: 3, voz_prontas: 1, voz_total: 3, imagens_prontas: 2, videos_prontos: 0, total: 3 }

async function montar_cab(ep: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const props = { projeto_id: 'p1', episodio: ep as never, total_episodios: 3, anterior_concluido: true, progresso, pesos_video_ok: true, ...extra }
  const router = montar_na_rota(<CabecalhoEpisodio {...props} />)
  await screen.findByTestId('cabecalho-episodio')
  return router
}
const abrir_avancado = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByTestId('avancado'))

describe('cabecalho_episodio', () => {
  it('Próximo episódio: a seta direita no 1 vai para /episodios/2', async () => {
    const router = await montar_cab(episodio(1))
    await userEvent.setup().click(screen.getByTestId('ep-seguinte'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/projetos/p1/episodios/2'))
  })

  it('seta anterior desabilitada no episódio 1', async () => {
    await montar_cab(episodio(1))
    expect(screen.getByTestId('ep-anterior')).toBeDisabled()
    expect(screen.getByTestId('ep-titulo')).toHaveTextContent('Episódio 1 · Título 1')
    expect(screen.getByTestId('ep-resumo-passos')).toHaveTextContent('3 cenas · voz 1/3 · imagem 2/3 · vídeo 0/3 · vídeo final: pendente')
  })

  it('Gerar só as vozes: abre Avançado, chama com ["voz"] e aplica os jobs na fila', async () => {
    const user = userEvent.setup()
    await montar_cab(episodio(1))
    await abrir_avancado(user)
    await user.click(await screen.findByTestId('gerar-vozes'))
    await waitFor(() => expect(api.gerar_pendente_episodio).toHaveBeenCalledWith('p1', 1, ['voz']))
    expect(useFilaStore.getState().jobs.map((j) => j.id)).toEqual(['j1'])
  })

  it('Gerar episódio inteiro: sem tipos; botões por tipo só dentro de Avançado', async () => {
    await montar_cab(episodio(1))
    expect(screen.queryByTestId('gerar-vozes')).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByTestId('gerar-episodio-inteiro'))
    await waitFor(() => expect(api.gerar_pendente_episodio).toHaveBeenCalledWith('p1', 1, undefined))
    expect(useFilaStore.getState().jobs.map((j) => j.id)).toEqual(['j1'])
  })

  it('Assistir episódio abre o player', async () => {
    await montar_cab(episodio(1))
    await userEvent.setup().click(screen.getByTestId('assistir-episodio'))
    expect(await screen.findByTestId('player-episodio')).toBeInTheDocument()
    expect(api.obter_previa_episodio).toHaveBeenCalledWith('p1', 1)
  })

  it('Anterior não concluído: Gerar este episódio desabilitado com o motivo', async () => {
    await montar_cab(episodio(2, { cenas: 0, estado: 'pendente' }), { anterior_concluido: false })
    expect(screen.getByTestId('gerar-este-episodio')).toBeDisabled()
    expect(screen.getByTestId('cabecalho-episodio')).toHaveTextContent('Conclua o episódio 1 antes')
  })

  it('Gerar este episódio sem cenas: chama gerar_episodio', async () => {
    await montar_cab(episodio(1, { cenas: 0, estado: 'pendente' }))
    await userEvent.setup().click(screen.getByTestId('gerar-este-episodio'))
    await waitFor(() => expect(api.gerar_episodio).toHaveBeenCalledWith('p1', 1))
  })

  it('Gerar de novo pede confirmação e só então chama gerar_episodio', async () => {
    const user = userEvent.setup()
    await montar_cab(episodio(1))
    await user.click(screen.getByTestId('regerar-episodio'))
    expect(api.gerar_episodio).not.toHaveBeenCalled()
    await user.click(await screen.findByTestId('confirmar-regerar'))
    await waitFor(() => expect(api.gerar_episodio).toHaveBeenCalledWith('p1', 1))
  })

  it('409 prompt_sem_ingles mostra o aviso sem inglês', async () => {
    api.gerar_pendente_episodio.mockRejectedValueOnce(Object.assign(new Error('Sem inglês'), { codigo: 'prompt_sem_ingles' }))
    const user = userEvent.setup()
    await montar_cab(episodio(1))
    await abrir_avancado(user)
    await user.click(await screen.findByTestId('gerar-imagens'))
    expect(await screen.findByTestId('aviso-sem-ingles')).toHaveTextContent('Completar as traduções')
  })

  it('Rui sem voz: aviso, e voz, vídeo e episódio inteiro desativados com o motivo; imagens ativo', async () => {
    useProjetoAtualStore.setState({
      id: 'p1', projeto: { id: 'p1', modo_voz: 'personagens' } as never, personagens: [{ id: 'r', nome: 'Rui', voz: null }] as never,
    })
    const user = userEvent.setup()
    await montar_cab(episodio(1))
    expect(screen.getByTestId('aviso-sem-voz')).toHaveTextContent('Falta voz para: Rui.')
    expect(screen.getByTestId('gerar-episodio-inteiro')).toBeDisabled()
    await abrir_avancado(user)
    for (const id of ['gerar-vozes', 'gerar-videos']) expect(await screen.findByTestId(id), id).toBeDisabled()
    expect(screen.getByTestId('gerar-imagens')).toBeEnabled()
    expect(document.querySelector('[title="Falta voz para: Rui"]')).not.toBeNull()
  })

  it('sem pendência de voz: sem aviso e botões ativos', async () => {
    await montar_cab(episodio(1))
    expect(screen.queryByTestId('aviso-sem-voz')).not.toBeInTheDocument()
    expect(screen.getByTestId('gerar-episodio-inteiro')).toBeEnabled()
  })
})

const VOZ = { id: 'v1', nome: 'Voz 1', genero: 'feminino' }
const cena = (ordem: number, falante = 'narrador') => ({ ordem, episodio: 1, texto_fala: 'x', falante })
const episodio_d = (extra: Record<string, unknown> = {}) => ({
  numero: 1, titulo: 'Começo', resumo: 'Resumo do ep.', cenas: 2, duracao_s: 8, estado: 'pronto',
  paginas: '3–5', momentos: [], concluido: false, memoria: null, final: { existe: true, desatualizado: false }, ...extra,
})

type OpcoesDados = { ep?: Record<string, unknown>; cenas?: unknown[]; seguinte?: boolean; modo_voz?: string }
function montar_dados(o: OpcoesDados = {}) {
  api.listar_vozes.mockResolvedValue([VOZ])
  const recarregar = vi.fn().mockResolvedValue(undefined)
  useProjetoAtualStore.setState({
    id: 'p1', projeto: { id: 'p1', titulo: 'Lenda', modo_voz: o.modo_voz } as never, personagens: [{ id: 'l', nome: 'Lia' }] as never, recarregar,
  })
  const on_alterado = vi.fn()
  const r = render(
    <DadosEpisodio
      projeto_id="p1" episodio={episodio_d(o.ep) as never} cenas_do_ep={(o.cenas ?? [cena(1), cena(2, 'Lia')]) as never}
      seguinte_tem_cenas={o.seguinte ?? false} on_alterado={on_alterado}
    />,
  )
  return { ...r, on_alterado }
}
const marcadores = async () => (await screen.findAllByTestId('marcador-dono')).map((m) => m.textContent)

describe('dados_episodio', () => {
  it('mostra o resumo e as páginas do documento', async () => {
    montar_dados()
    expect(screen.getByTestId('dados-episodio')).toHaveTextContent('Resumo do ep.')
    expect(screen.getByTestId('episodio-paginas')).toHaveTextContent('Páginas 3–5')
    await marcadores()
  })

  it('Concluir bloqueado: sem vídeo final, desabilitado com o motivo', async () => {
    montar_dados({ ep: { final: { existe: false, desatualizado: false } } })
    expect(screen.getByTestId('concluir-episodio')).toBeDisabled()
    expect(screen.getByTestId('motivo-concluir')).toHaveTextContent('Exporte o vídeo final do episódio')
    await marcadores()
  })

  it('Concluir habilitado com final em dia: chama concluir_episodio e avisa `on_alterado`', async () => {
    api.concluir_episodio.mockResolvedValue({})
    const { on_alterado } = montar_dados()
    const botao = screen.getByTestId('concluir-episodio')
    expect(botao).toBeEnabled()
    await userEvent.setup().click(botao)
    await waitFor(() => expect(api.concluir_episodio).toHaveBeenCalledWith('p1', 1))
    await waitFor(() => expect(on_alterado).toHaveBeenCalledTimes(1))
  })

  it('Reabrir: habilitado sem cenas no seguinte; desabilitado com cenas', async () => {
    api.reabrir_episodio.mockResolvedValue({})
    const livre = montar_dados({ ep: { concluido: true }, seguinte: false })
    const botao = screen.getByTestId('reabrir-episodio')
    expect(botao).toBeEnabled()
    await userEvent.setup().click(botao)
    await waitFor(() => expect(api.reabrir_episodio).toHaveBeenCalledWith('p1', 1))
    await waitFor(() => expect(livre.on_alterado).toHaveBeenCalledTimes(1))
    livre.unmount()
    montar_dados({ ep: { concluido: true }, seguinte: true })
    expect(screen.getByTestId('reabrir-episodio')).toBeDisabled()
  })

  it('falha ao concluir mostra o erro', async () => {
    api.concluir_episodio.mockRejectedValue(new Error('Sem final'))
    montar_dados()
    await userEvent.setup().click(screen.getByTestId('concluir-episodio'))
    expect(await screen.findByTestId('erro-dados-episodio')).toHaveTextContent('Sem final')
  })

  it('Vozes, modo narrado: só o Narrador', async () => {
    montar_dados({ modo_voz: 'narrado', cenas: [cena(1, 'Lia')] })
    expect(await marcadores()).toEqual(['Voz de Narrador'])
  })

  it('Vozes, modo personagens: Narrador e Lia', async () => {
    montar_dados({ modo_voz: 'personagens' })
    expect(await marcadores()).toEqual(['Voz de Narrador', 'Voz de Lia'])
    expect(screen.getByTestId('voz-episodio-narrador')).toBeInTheDocument()
    expect(screen.getByTestId('voz-episodio-l')).toBeInTheDocument()
  })

  it('Memória: visível só quando concluído', async () => {
    const aberto = montar_dados()
    expect(screen.queryByTestId('memoria-episodio')).not.toBeInTheDocument()
    await marcadores()
    aberto.unmount()
    montar_dados({ ep: { concluido: true, memoria: 'texto' } })
    expect(screen.getByTestId('memoria-episodio')).toBeInTheDocument()
    await marcadores()
  })
})

describe('memoria_episodio', () => {
  const montar_memoria = (extra: Partial<Parameters<typeof MemoriaEpisodio>[0]> = {}) => {
    const on_salvo = vi.fn()
    render(<MemoriaEpisodio projeto_id="p1" numero={1} memoria="texto antigo" escrevendo={false} on_salvo={on_salvo} {...extra} />)
    return on_salvo
  }

  it('Editar a memória: muda, salva e avisa `on_salvo`', async () => {
    api.salvar_memoria.mockResolvedValue({ episodio: {} })
    const on_salvo = montar_memoria()
    const botao = screen.getByTestId('btn-salvar-memoria')
    expect(botao).toBeDisabled()
    fireEvent.change(screen.getByTestId('campo-memoria'), { target: { value: 'texto novo' } })
    expect(botao).toBeEnabled()
    await userEvent.setup().click(botao)
    await waitFor(() => expect(api.salvar_memoria).toHaveBeenCalledWith('p1', 1, 'texto novo'))
    await waitFor(() => expect(on_salvo).toHaveBeenCalledTimes(1))
  })

  it('Escrevendo a memória… enquanto o job roda, sem o campo', () => {
    montar_memoria({ memoria: null, escrevendo: true })
    expect(screen.getByTestId('memoria-escrevendo')).toHaveTextContent('Escrevendo a memória…')
    expect(screen.queryByTestId('campo-memoria')).not.toBeInTheDocument()
  })

  it('falha ao salvar mostra o erro', async () => {
    api.salvar_memoria.mockRejectedValue(new Error('Não deu'))
    montar_memoria()
    fireEvent.change(screen.getByTestId('campo-memoria'), { target: { value: 'outro' } })
    await userEvent.setup().click(screen.getByTestId('btn-salvar-memoria'))
    expect(await screen.findByTestId('memoria-erro')).toHaveTextContent('Não deu')
  })
})
