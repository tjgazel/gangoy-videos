// frontend-react · 6.7 · Episódio, parte 1: a tela (editar_episodio) e o filtro "Só pronúncia a revisar".
// Reproduz testes/ui/editar_episodio.test.ts e os casos do filtro de testes/ui/pronuncia_cena.test.ts.
// O cabeçalho, os dados e a memória ficam em episodio_cabecalho.test.tsx.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  listar_episodios: vi.fn(),
  listar_pacotes_movimento: vi.fn(),
  gerar_episodio: vi.fn(),
  concluir_episodio: vi.fn(),
  reabrir_episodio: vi.fn(),
  obter_montagem: vi.fn(),
  exportar_mp4: vi.fn(),
  ErroApi: class ErroApi extends Error {},
  listar_vozes: vi.fn(),
  uso_vozes: vi.fn(),
  atualizar_projeto: vi.fn(),
  atualizar_voz_personagem: vi.fn(),
  excluir_voz_local: vi.fn(),
  obter_estado_voz: vi.fn(),
  obter_estado_render: vi.fn(),
  editar_cena: vi.fn(),
  gerar_voz_cena: vi.fn(),
  renderizar_cena: vi.fn(),
  gerar_video_cena: vi.fn(),
  gerar_pendente_episodio: vi.fn(),
  obter_previa_episodio: vi.fn(),
  completar_traducoes: vi.fn(),
  traduzir_campo: vi.fn(),
  gerar_midia_cena: vi.fn(),
  salvar_memoria: vi.fn(),
  url_midia: (id: string, c: string) => `/midia/${id}/${c}`,
  url_api_midia: (c: string) => c,
}))
vi.mock('@/api', () => api)
const lt = vi.hoisted(() => ({
  obter_linha_do_tempo: vi.fn(),
  montar_linha_do_tempo: vi.fn(),
  ajustar_linha_do_tempo: vi.fn(),
  transcrever_falas: vi.fn(),
}))
vi.mock('@/api_linha_do_tempo', () => lt)
// O Remotion não monta no happy-dom sem o ambiente do navegador: o player é falso e só expõe o controle.
vi.mock('@remotion/player', async () => {
  const React = await import('react')
  const controle = { seekTo: vi.fn(), toggle: vi.fn(), play: vi.fn(), pause: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() }
  const Player = React.forwardRef((_p: object, ref) => {
    React.useImperativeHandle(ref, () => controle, [])
    return <div data-testid="player-fake" />
  })
  return { Player }
})

import EditarEpisodio from '@/telas/projeto/editar_episodio'
import { reiniciar_fila } from '@/stores/fila'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'

let erro_console: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erro_console = vi.spyOn(console, 'error').mockImplementation(() => {})
  reiniciar_fila()
  reiniciar_projeto_atual()
  for (const f of Object.values(api)) if (typeof f === 'function' && 'mockReset' in f) (f as ReturnType<typeof vi.fn>).mockReset()
  api.listar_pacotes_movimento.mockResolvedValue([])
  api.listar_vozes.mockResolvedValue([])
  api.uso_vozes.mockResolvedValue([])
  api.completar_traducoes.mockResolvedValue({ jobs: [] })
  api.obter_montagem.mockResolvedValue({ episodios: [], cenas: [], final: { presente: false } })
  for (const f of Object.values(lt)) f.mockReset()
  lt.obter_linha_do_tempo.mockResolvedValue(null)
})
afterEach(() => {
  // Fumaça: sem console.error e sem atributos vazando como texto.
  expect(erro_console.mock.calls.map((c: unknown[]) => String(c[0]).slice(0, 200))).toEqual([])
  expect(document.body.textContent).not.toMatch(/title=|data-testid=/)
  erro_console.mockRestore()
})

const cena = (ordem: number, episodio: number, texto_fala: string | null, falante = 'narrador') => ({
  id: `c${ordem}`, projeto_id: 'p1', ordem, episodio, texto_fala, falante, prompt_visual: `visual ${ordem}`,
  descricao: `d${ordem}`, duracao_s: 4, seed: 1,
})
const voz_cena = (ordem: number, audio: boolean, desatualizada = false) => ({ ordem, status: null, audio, atualizado_em: null, desatualizada })
const render_cena = (ordem: number, imagem: boolean, video: boolean) => ({
  ordem, imagem, imagem_atualizada_em: imagem ? 1 : null, video, video_url: video ? 'x?v=1' : null,
  imagem_desatualizada: false, video_desatualizado: false,
})
const previa = (ordem: number) => ({ ordem, duracao_s: 4, video_url: null, imagem_url: null, audio_url: null, legendas: [] })
const ep = (numero: number, titulo: string, cenas: number) => ({
  numero, titulo, resumo: '', cenas, duracao_s: cenas * 4, estado: 'pronto', concluido: false, final: { existe: false, desatualizado: false },
})

type Opcoes = { modo_voz?: string; vozes?: unknown[]; cenas?: unknown[]; personagens?: unknown[]; modo_video?: string }

function preparar(o: Opcoes = {}) {
  api.listar_vozes.mockResolvedValue(o.vozes ?? [])
  api.listar_episodios.mockResolvedValue({ plano_aprovado: true, episodios: [ep(1, 'Começo', 3), ep(2, 'Fim', 1)] })
  // Cena 2: voz desatualizada. Cena 3: imagem pendente. Cena 1 pronta; cena 4 é do episódio 2.
  api.obter_estado_voz.mockResolvedValue({ alias: 'p1', cenas: [voz_cena(1, true), voz_cena(2, true, true), voz_cena(3, true), voz_cena(4, false)] })
  api.obter_estado_render.mockResolvedValue({
    alias: 'p1',
    cenas: [render_cena(1, true, true), render_cena(2, true, true), render_cena(3, false, true), render_cena(4, false, false)],
    final: { presente: false, caminho: null, tamanho_bytes: null },
  })
  api.obter_previa_episodio.mockImplementation(async (_id: string, n: number) => ({ cenas: n === 1 ? [previa(1), previa(2), previa(3)] : [previa(4)] }))
  useProjetoAtualStore.setState({
    id: 'p1',
    projeto: { id: 'p1', titulo: 'Lenda', modo_voz: o.modo_voz, modo_video: o.modo_video } as never,
    cenas: (o.cenas ?? [cena(1, 1, 'Olá'), cena(2, 1, 'Fala antiga'), cena(3, 1, 'Fim'), cena(4, 2, 'Outro')]) as never,
    personagens: (o.personagens ?? [{ id: 'a', nome: 'Rei' }]) as never,
    recarregar: vi.fn().mockResolvedValue(undefined),
  })
}

async function montar(o: Opcoes = {}) {
  preparar(o)
  const router = createMemoryRouter([{ path: '/projetos/:id/episodios/:n', element: <EditarEpisodio /> }], {
    initialEntries: ['/projetos/p1/episodios/1'],
  })
  render(<RouterProvider router={router} />)
  await screen.findByTestId('cabecalho-episodio')
  await waitFor(() => expect(api.obter_estado_render).toHaveBeenCalled())
  return router
}
const cards = () => screen.queryAllByTestId(/^card-cena-\d+$/)

describe('editar_episodio', () => {
  it('ordem das seções: cabeçalho, grade de cenas, dados e vídeo final', async () => {
    await montar()
    await screen.findByTestId('grade-cenas')
    const ids = ['cabecalho-episodio', 'grade-cenas', 'dados-episodio', 'final-episodio']
    const els = ids.map((t) => screen.getByTestId(t))
    for (let i = 0; i < els.length - 1; i++) {
      expect(els[i].compareDocumentPosition(els[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING, ids[i]).toBeTruthy()
    }
    expect(screen.queryByTestId('voltar-roteiro')).not.toBeInTheDocument()
  })

  it('um card por cena do episódio, com a mídia da cena', async () => {
    await montar()
    await waitFor(() => expect(within(screen.getByTestId('card-cena-2')).getByTestId('estado-cena')).toHaveTextContent('Desatualizada'))
    expect(cards()).toHaveLength(3)
    expect(screen.queryByTestId('card-cena-4')).not.toBeInTheDocument()
    // Cada card recebe a prévia da própria ordem (o player de prévia substitui o bloco de mídia).
    expect(within(screen.getByTestId('card-cena-2')).getByTestId('previa-cena')).toBeInTheDocument()
    expect(within(screen.getByTestId('card-cena-3')).getByTestId('estado-cena')).toHaveTextContent('Falta gerar')
    expect(within(screen.getByTestId('card-cena-1')).getByTestId('estado-cena')).toHaveTextContent('Pronta')
  })

  it('a voz usada aparece pelo nome amigável, não pelo id', async () => {
    api.uso_vozes.mockResolvedValue([{ dono: 'narrador', nome: 'Narrador', voz: 'pm_alex' }])
    preparar({ vozes: [{ id: 'pm_alex', nome: 'Pm Alex' }] })
    // Sem prévia, o card mostra o bloco de mídia com a voz usada.
    api.obter_previa_episodio.mockResolvedValue({ cenas: [] })
    api.uso_vozes.mockResolvedValue([{ dono: 'narrador', nome: 'Narrador', voz: 'pm_alex' }])
    const router = createMemoryRouter([{ path: '/projetos/:id/episodios/:n', element: <EditarEpisodio /> }], { initialEntries: ['/projetos/p1/episodios/1'] })
    render(<RouterProvider router={router} />)
    const card = await screen.findByTestId('card-cena-1')
    await waitFor(() => expect(card).toHaveTextContent('Pm Alex'))
    expect(card).not.toHaveTextContent('pm_alex')
  })

  it('trocar o :n recarrega as cenas do outro episódio', async () => {
    const router = await montar()
    expect(cards()).toHaveLength(3)
    const antes = api.listar_episodios.mock.calls.length
    await act(async () => { await router.navigate('/projetos/p1/episodios/2') })
    await waitFor(() => expect(api.listar_episodios.mock.calls.length).toBeGreaterThan(antes))
    await waitFor(() => expect(cards()).toHaveLength(1))
    expect(screen.getByTestId('card-cena-4')).toBeInTheDocument()
  })

  it('salvar um card chama a edição da cena e gerar chama a geração por cena', async () => {
    api.editar_cena.mockResolvedValue({})
    api.gerar_voz_cena.mockResolvedValue({ jobs: [] })
    await montar()
    const user = userEvent.setup()
    const card = screen.getByTestId('card-cena-2')
    fireEvent.change(within(card).getByTestId('campo-fala'), { target: { value: 'Fala nova' } })
    await user.click(within(card).getByTestId('btn-salvar'))
    await waitFor(() => expect(api.editar_cena).toHaveBeenCalledWith('p1', 2, { texto_fala: 'Fala nova' }))
    await waitFor(() => expect(within(card).getByTestId('campo-fala')).toBeInTheDocument())
    // Com edições não salvas o card bloqueia a geração; a cena 1 está limpa.
    const limpa = screen.getByTestId('card-cena-1')
    await user.click(within(within(limpa).getByTestId('avancado')).getByText('Avançado'))
    await user.click(within(limpa).getByTestId('btn-gerar-voz'))
    await waitFor(() => expect(api.gerar_voz_cena).toHaveBeenCalledWith('p1', 1))
  })

  it('falha ao salvar mostra o alerta com mensagem e sugestão', async () => {
    api.editar_cena.mockRejectedValue(Object.assign(new Error('Falhou feio'), { sugestao: 'Tente de novo' }))
    await montar()
    const card = screen.getByTestId('card-cena-1')
    fireEvent.change(within(card).getByTestId('campo-fala'), { target: { value: 'x' } })
    await userEvent.setup().click(within(card).getByTestId('btn-salvar'))
    const alerta = await screen.findByTestId('alerta-erro-episodio')
    expect(alerta).toHaveTextContent('Falhou feio')
    expect(alerta).toHaveTextContent('Tente de novo')
  })

  it('Gerar o pendente (cabeçalho) sem prompt em inglês: mostra "Completar as traduções"', async () => {
    api.gerar_pendente_episodio.mockRejectedValue(Object.assign(new Error('Prompt sem tradução para o inglês.'), { codigo: 'prompt_sem_ingles' }))
    await montar()
    const user = userEvent.setup()
    await user.click(screen.getAllByTestId('avancado')[0])
    await user.click(await screen.findByTestId('gerar-imagens'))
    expect(await screen.findByTestId('aviso-sem-ingles')).toBeInTheDocument()
  })

  it('carrega a prévia do episódio e repassa a de cada ordem aos cards', async () => {
    const router = await montar()
    expect(api.obter_previa_episodio).toHaveBeenCalledWith('p1', 1)
    await act(async () => { await router.navigate('/projetos/p1/episodios/2') })
    await waitFor(() => expect(api.obter_previa_episodio).toHaveBeenCalledWith('p1', 2))
  })

  it('a faixa de duração 3–12 chega ao card num projeto ken_burns', async () => {
    await montar({ modo_video: 'ken_burns' })
    const user = userEvent.setup()
    const card = screen.getByTestId('card-cena-1')
    await user.click(within(within(card).getByTestId('avancado')).getByText('Avançado'))
    await user.click(within(card).getByTestId('campo-duracao'))
    const opcoes = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(opcoes[0]).toBe('3')
    expect(opcoes[opcoes.length - 1]).toBe('12')
  })

  it('sem linha do tempo: mostra a grade, as pendências e "Assistir episódio" desabilitado', async () => {
    await montar()
    expect(await screen.findByTestId('pendencias-narracao')).toBeInTheDocument()
    expect(screen.getByTestId('grade-cenas')).toBeInTheDocument()
    expect(screen.queryByTestId('estudio-episodio')).not.toBeInTheDocument()
    expect(screen.getByTestId('assistir-episodio')).toBeDisabled()
  })

  describe('com linha do tempo montada', () => {
    const estilo = { fonte: 'Inter', cor_texto: '#fff', cor_destaque: '#f5b700', posicao: 'baixo', max_palavras: 4 }
    const item = (n: number, ini: number, fim: number) => ({
      id: `i${n}`, cena_id: `c${n}`, inicio_s: ini, fim_s: fim, visual: { tipo: 'espera', numero: n },
    })
    const resposta = (desatualizada = false) => ({
      linha_do_tempo: {
        versao: 1, fps: 30, largura: 1920, altura: 1080, duracao_s: 12, estilo_legenda: estilo,
        trilhas: [{ id: 'c', tipo: 'cenas', itens: [item(1, 0, 4), item(2, 4, 8), item(3, 8, 12)] }],
      },
      ajustes: { cortes: [] }, desatualizada, pendencias: [],
    })

    it('layout do Estúdio: cabeçalho, player, inspector, trilhas, dados e vídeo final, sem a grade', async () => {
      lt.obter_linha_do_tempo.mockResolvedValue(resposta())
      await montar()
      await screen.findByTestId('estudio-episodio')
      expect(screen.getByTestId('player-fake')).toBeInTheDocument()
      expect(screen.getByTestId('inspector-cena')).toBeInTheDocument()
      expect(screen.getAllByTestId(/^bloco-cena-\d+$/)).toHaveLength(3)
      expect(screen.queryByTestId('grade-cenas')).not.toBeInTheDocument()
      expect(screen.queryByTestId('pendencias-narracao')).not.toBeInTheDocument()
      const ids = ['cabecalho-episodio', 'estudio-episodio', 'linha-do-tempo-estudio', 'dados-episodio', 'final-episodio']
      const els = ids.map((t) => screen.getByTestId(t))
      for (let i = 0; i < els.length - 1; i++) {
        expect(els[i].compareDocumentPosition(els[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING, ids[i]).toBeTruthy()
      }
    })

    it('clicar na cena 2 abre o inspector dela; desatualizada mostra o aviso', async () => {
      lt.obter_linha_do_tempo.mockResolvedValue(resposta(true))
      await montar()
      expect(await screen.findByTestId('aviso-linha-desatualizada')).toBeInTheDocument()
      await userEvent.setup().click(screen.getByTestId('bloco-cena-2'))
      expect(within(screen.getByTestId('inspector-cena')).getByTestId('card-cena-2')).toBeInTheDocument()
    })
  })
})

type Pronuncia = { estado: 'ok' | 'revisar' | 'nao_verificada' | null; semelhanca?: number }
const cena_p = (ordem: number, p: Pronuncia = { estado: null }) => ({
  ...cena(ordem, 1, `fala ${ordem}`),
  pronuncia_estado: p.estado, pronuncia_semelhanca: p.semelhanca ?? null, pronuncia_trecho: null, pronuncia_em: p.estado ? 1 : null,
})
const REVISAR: Pronuncia = { estado: 'revisar', semelhanca: 0.6 }

describe('filtro "Só pronúncia a revisar" na lista de cenas', () => {
  async function montar_filtro(cenas: unknown[]) {
    preparar({ cenas, personagens: [] })
    api.listar_episodios.mockResolvedValue({ plano_aprovado: true, episodios: [ep(1, 'Começo', cenas.length)] })
    api.obter_estado_voz.mockResolvedValue({ alias: 'p1', cenas: [] })
    api.obter_estado_render.mockResolvedValue({ alias: 'p1', cenas: [], final: { presente: false, caminho: null, tamanho_bytes: null } })
    api.obter_previa_episodio.mockResolvedValue({ cenas: [] })
    const router = createMemoryRouter([{ path: '/projetos/:id/episodios/:n', element: <EditarEpisodio /> }], { initialEntries: ['/projetos/p1/episodios/1'] })
    render(<RouterProvider router={router} />)
    await screen.findByTestId('cabecalho-episodio')
    await waitFor(() => expect(api.obter_estado_render).toHaveBeenCalled())
  }

  it('com 10 cenas e 2 a revisar, ligar o filtro mostra só as 2', async () => {
    const cenas = Array.from({ length: 10 }, (_, i) => cena_p(i + 1, i === 2 || i === 6 ? REVISAR : { estado: 'ok', semelhanca: 0.9 }))
    await montar_filtro(cenas)
    expect(cards()).toHaveLength(10)
    const filtro = screen.getByTestId('filtro-pronuncia')
    expect(filtro).toHaveTextContent('Só pronúncia a revisar')
    expect(filtro).toHaveTextContent('2')
    await userEvent.setup().click(within(filtro).getByRole('switch'))
    await waitFor(() => expect(cards().map((c) => c.getAttribute('data-testid'))).toEqual(['card-cena-3', 'card-cena-7']))
  })

  it('sem cenas a revisar, o filtro fica oculto', async () => {
    await montar_filtro([cena_p(1, { estado: 'ok' }), cena_p(2)])
    expect(screen.queryByTestId('filtro-pronuncia')).not.toBeInTheDocument()
  })
})
