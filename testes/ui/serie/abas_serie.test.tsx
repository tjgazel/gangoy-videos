// Tarefa 6.6 (frontend-react) · abas Vídeos e Configurações da série (porte de testes/ui/aba_videos e
// aba_configuracoes).
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const GB = 1024 ** 3
const api = vi.hoisted(() => ({
  listar_episodios: vi.fn(),
  obter_montagem: vi.fn(),
  url_midia: (id: string, caminho: string) => `http://api/api/midia/${id}/${caminho}`,
  atualizar_projeto: vi.fn(),
  gerar_enredo: vi.fn(),
  listar_modelos: vi.fn(),
  listar_modelos_ollama: vi.fn(),
  listar_loras: vi.fn(),
  listar_vozes: vi.fn(),
  listar_pacotes_movimento: vi.fn(),
  instalar_pacote_movimento: vi.fn(),
  obter_vozes_padrao: vi.fn(async () => ({ faltam: 0, aviso: null })),
}))
vi.mock('@/api', async (original) => ({ ...(await original<typeof import('@/api')>()), ...api }))

vi.mock('@/componentes/serie/cards_visual', () => ({
  CardsVisual: ({ on_escolher }: { valor: string | null; on_escolher: (id: string) => void }) => (
    <div data-testid="cards-visual">
      {['desenho_2d', 'animacao_3d', 'realista', 'livro_ilustrado'].map((id) => (
        <button key={id} type="button" data-testid={`card-visual-${id}`} onClick={() => on_escolher(id)}>{id}</button>
      ))}
    </div>
  ),
}))

import AbaVideos from '@/telas/projeto/aba_videos'
import AbaConfiguracoes from '@/telas/projeto/aba_configuracoes'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'
import { reiniciar_fila } from '@/stores/fila'

let erro: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erro = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.clearAllMocks()
  reiniciar_projeto_atual()
  reiniciar_fila()
})
afterEach(() => {
  expect(erro).not.toHaveBeenCalled()
  erro.mockRestore()
  delete (window as { gangoy?: unknown }).gangoy
})

function sem_vazamento(c: HTMLElement) {
  expect(c.textContent).not.toContain('title=')
  expect(c.textContent).not.toContain('data-testid=')
}

function montar(Aba: () => React.ReactElement) {
  const router = createMemoryRouter(
    [{ path: '/projetos/:id/*', element: <Aba /> }, { path: '/sistema', element: <p>sistema</p> }],
    { initialEntries: ['/projetos/p1/aba'] },
  )
  return render(<RouterProvider router={router} />)
}

describe('aba_videos', () => {
  const base = { concluido: true, memoria: null, momentos: [], duracao_s: 10, resumo: 'r', cenas: 3, estado: 'pronto' }
  const ep = (numero: number, existe = true, desatualizado = false) => ({
    ...base, numero, titulo: `Ep ${numero}`, final: { existe, desatualizado },
  })

  async function montar_aba(episodios: object[]) {
    api.listar_episodios.mockResolvedValue({ plano_aprovado: true, episodios })
    api.obter_montagem.mockResolvedValue({ cenas: [], episodios: [], final: { caminho: 'D:\\ws\\p1\\video_final.mp4' } })
    useProjetoAtualStore.setState({ id: 'p1' })
    const r = montar(AbaVideos)
    await waitFor(() => expect(api.listar_episodios).toHaveBeenCalledWith('p1'))
    return r
  }

  it('dois_finais_um_desatualizado', async () => {
    const { container } = await montar_aba([ep(1), ep(2, true, true), ep(3, false)])
    await screen.findByText('Episódio 1 · Ep 1')
    const videos = container.querySelectorAll('video')
    expect(videos).toHaveLength(2)
    expect(videos[0].getAttribute('preload')).toBe('none')
    expect(videos[0].getAttribute('src')).toContain('video_final_ep1.mp4')
    expect(container.textContent).not.toContain('Ep 3')
    const avisos = screen.getAllByTestId('aviso-desatualizado')
    expect(avisos).toHaveLength(1)
    expect(avisos[0]).toHaveTextContent('Desatualizado: exporte de novo na tela do episódio')
    expect(screen.getAllByText('Abrir episódio').length).toBe(2)
    expect(screen.getAllByTestId('link-abrir-episodio')[0]).toHaveAttribute('href', '/projetos/p1/episodios/1')
    sem_vazamento(container)
  })

  it('estado_vazio', async () => {
    const { container } = await montar_aba([ep(1, false)])
    await screen.findByText('Nenhum vídeo final ainda. O vídeo de cada episódio é exportado na tela do episódio.')
    expect(container.querySelectorAll('video')).toHaveLength(0)
  })

  it('lista_os_tres_arquivos', async () => {
    await montar_aba([ep(1), ep(2)])
    await screen.findByText('Episódio 2 · Ep 2')
    for (const ext of ['srt', 'vtt', 'm4a']) expect(screen.getByText(`video_final_ep2.${ext}`)).toBeInTheDocument()
  })

  it('abrir_pasta_oculto_fora_do_electron', async () => {
    await montar_aba([ep(1)])
    await screen.findByText('Episódio 1 · Ep 1')
    expect(screen.queryByText('Abrir pasta')).not.toBeInTheDocument()
  })

  it('abrir_pasta_visivel_no_electron', async () => {
    const abrir_pasta = vi.fn(async () => ({ ok: true }))
    ;(window as { gangoy?: unknown }).gangoy = { abrir_pasta }
    await montar_aba([ep(1)])
    const botao = await screen.findByText('Abrir pasta')
    await userEvent.click(botao)
    await waitFor(() => expect(abrir_pasta).toHaveBeenCalledWith('D:\\ws\\p1\\video_final.mp4'))
  })
})

describe('aba_configuracoes', () => {
  const projeto = {
    id: 'p1', titulo: 'Lenda', descricao: 'Ideia antiga', modelo: 'llama3', estilo: null, resolucao: '720p',
    duracao_cena_s: 5, num_cenas: 1, modo_voz: 'narrado', voz_narrador: 'voxcpm/padrao-adulto_f1', checkpoint: 'a.safetensors',
    modo_video: 'ken_burns', modelo_movimento: 'ltx', fallback_ken_burns: false, max_min_episodio: 5,
    modo_documento: 'resumo', nivel_resumo: 'detalhado', documento_nome: 'historia.pdf', documento_caracteres: 100,
    documento_paginas_total: 12, documento_pagina_inicio: 1, documento_pagina_fim: 12, alias: 'p1', enredo: 'x',
    criado_em: 1, atualizado_em: 1,
  }
  function pacote(id: 'ltx' | 'wan', estado: 'ausente' | 'parcial') {
    return {
      id, nome: id === 'ltx' ? 'LTX-Video' : 'Wan 2.2 5B', estado, tamanho_bytes: 10 * GB, faltam_bytes: 5 * GB, vram_min_gb: 6,
      arquivos: [
        { id: `${id}_a`, nome: 'A', tamanho_bytes: 5 * GB, estado: 'instalado' },
        { id: `${id}_b`, nome: 'B', tamanho_bytes: 5 * GB, estado: 'ausente' },
      ],
    }
  }
  let recarregar: ReturnType<typeof vi.fn<() => Promise<void>>>

  async function montar_aba(extra: object = {}, estado_wan: 'ausente' | 'parcial' = 'ausente') {
    api.listar_pacotes_movimento.mockResolvedValue([pacote('ltx', 'ausente'), pacote('wan', estado_wan)])
    recarregar = vi.fn<() => Promise<void>>(async () => {})
    useProjetoAtualStore.setState({ id: 'p1', projeto: { ...projeto, ...extra } as never, recarregar })
    const r = montar(AbaConfiguracoes)
    await screen.findByTestId('btn-salvar-config')
    await waitFor(() => expect(api.listar_vozes).toHaveBeenCalled())
    return r
  }
  async function abrir_avancado(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByText('Avançado'))
  }
  async function escolher(user: ReturnType<typeof userEvent.setup>, rotulo: string, opcao: string) {
    await user.click(screen.getByRole('combobox', { name: rotulo }))
    await user.click(await screen.findByRole('option', { name: opcao }))
  }

  beforeEach(() => {
    api.atualizar_projeto.mockImplementation(async (_id: string, c: object) => ({ ...projeto, ...c }))
    api.gerar_enredo.mockResolvedValue({ jobs: [] })
    api.listar_modelos.mockResolvedValue([
      { id: 'a', nome: 'Modelo a', tipo: 'checkpoint', arquivo: 'a.safetensors', tamanho_bytes: 1, url: 'u', estado: 'instalado' },
    ])
    api.listar_modelos_ollama.mockResolvedValue([{ nome: 'llama3', tamanho_bytes: 4 * GB }])
    api.listar_loras.mockResolvedValue(['anime'])
    api.listar_vozes.mockResolvedValue([{ id: 'voxcpm/padrao-adulto_f1', nome: 'Dora', idioma: 'pt-BR', genero: 'f' }])
  })

  it('Avançado recolhido: vê os cards e só vê checkpoint, estilo e modo de vídeo ao abrir', async () => {
    const user = userEvent.setup()
    const { container } = await montar_aba()
    expect(screen.getByTestId('card-visual-livro_ilustrado')).toBeInTheDocument()
    for (const t of ['select-checkpoint', 'select-estilo', 'select-modo-video']) expect(screen.queryByTestId(t)).not.toBeInTheDocument()
    await abrir_avancado(user)
    for (const t of ['select-checkpoint', 'select-estilo', 'select-modo-video']) expect(await screen.findByTestId(t)).toBeInTheDocument()
    sem_vazamento(container)
  })

  it('escolher o card Livro ilustrado e salvar manda visual livro_ilustrado', async () => {
    const user = userEvent.setup()
    await montar_aba()
    await user.click(screen.getByTestId('card-visual-livro_ilustrado'))
    await user.click(screen.getByTestId('btn-salvar-config'))
    await waitFor(() => expect(api.atualizar_projeto).toHaveBeenCalledTimes(1))
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ visual: 'livro_ilustrado' }))
  })

  it('Salvar o modo de vídeo grava movimento/ltx e visual personalizado num único atualizar_projeto', async () => {
    const user = userEvent.setup()
    await montar_aba()
    await abrir_avancado(user)
    await escolher(user, 'Modo de vídeo', 'LTX-Video (leve)')
    expect(api.atualizar_projeto).not.toHaveBeenCalled()
    await user.click(screen.getByTestId('btn-salvar-config'))
    await waitFor(() => expect(recarregar).toHaveBeenCalled())
    expect(api.atualizar_projeto).toHaveBeenCalledTimes(1)
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({
      modo_video: 'movimento', modelo_movimento: 'ltx', visual: 'personalizado', descricao: 'Ideia antiga',
    }))
    expect(api.gerar_enredo).not.toHaveBeenCalled()
  })

  it('Ideia nova: cancelar não salva; confirmar salva e gera o enredo', async () => {
    const user = userEvent.setup()
    await montar_aba()
    const campo = screen.getByLabelText('Ideia da história')
    await user.clear(campo)
    await user.type(campo, 'Ideia nova')
    await user.click(screen.getByTestId('btn-salvar-config'))
    expect(await screen.findByText('O plano e as cenas serão gerados de novo a partir da nova ideia.')).toBeInTheDocument()
    await user.click(screen.getByTestId('cancelar-ideia'))
    expect(api.atualizar_projeto).not.toHaveBeenCalled()
    expect(api.gerar_enredo).not.toHaveBeenCalled()

    await user.click(screen.getByTestId('btn-salvar-config'))
    await user.click(await screen.findByTestId('confirmar-ideia'))
    await waitFor(() => expect(recarregar).toHaveBeenCalled())
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ descricao: 'Ideia nova' }))
    expect(api.gerar_enredo).toHaveBeenCalledWith('p1')
    expect(api.atualizar_projeto.mock.invocationCallOrder[0]).toBeLessThan(api.gerar_enredo.mock.invocationCallOrder[0])
  })

  it('Três modos e estado dos pesos', async () => {
    const user = userEvent.setup()
    await montar_aba({ modo_video: 'movimento', modelo_movimento: 'wan' }, 'parcial')
    await abrir_avancado(user)
    const gatilho = screen.getByRole('combobox', { name: 'Modo de vídeo' })
    expect(gatilho).toHaveTextContent('Wan 2.2 5B (qualidade)')
    await user.click(gatilho)
    const opcoes = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(opcoes).toEqual(['Ken Burns', 'LTX-Video (leve)', 'Wan 2.2 5B (qualidade)'])
    await user.keyboard('{Escape}')
    const pacote_wan = await screen.findByTestId('pacote-wan')
    expect(pacote_wan).toHaveTextContent('parcial')
    expect(screen.getByTestId('pacote-instalar')).toHaveTextContent('Instalar pesos (5.0 GB)')
    expect(screen.getByTestId('switch-fallback-ken-burns')).toBeInTheDocument()
  })

  it('mostra o modo do documento e salva a troca de modo e nível', async () => {
    const user = userEvent.setup()
    await montar_aba()
    const modo = screen.getByTestId('seletor-modo-documento')
    expect(within(modo).getByRole('radio', { name: /Resumo fiel/ })).toBeChecked()
    const nivel = screen.getByTestId('seletor-nivel-resumo')
    expect(within(nivel).getByRole('radio', { name: 'Detalhado' })).toBeChecked()
    await user.click(within(nivel).getByRole('radio', { name: 'Essencial' }))
    await user.click(screen.getByTestId('btn-salvar-config'))
    await waitFor(() => expect(api.atualizar_projeto).toHaveBeenCalledTimes(1))
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ modo_documento: 'resumo', nivel_resumo: 'essencial' }))

    await user.click(within(screen.getByTestId('seletor-modo-documento')).getByRole('radio', { name: /Inspiração/ }))
    expect(screen.queryByTestId('seletor-nivel-resumo')).not.toBeInTheDocument()
    await user.click(screen.getByTestId('btn-salvar-config'))
    await waitFor(() => expect(api.atualizar_projeto).toHaveBeenCalledTimes(2))
    expect(api.atualizar_projeto).toHaveBeenLastCalledWith('p1', expect.objectContaining({ modo_documento: 'inspiracao' }))
  })

  it('sem documento não mostra o seletor de modo', async () => {
    await montar_aba({ documento_nome: null, documento_paginas_total: null })
    expect(screen.queryByTestId('seletor-modo-documento')).not.toBeInTheDocument()
    expect(screen.getByTestId('config-documento')).toHaveTextContent('Documento: nenhum')
  })

  it('o documento é só leitura', async () => {
    await montar_aba()
    const leitura = screen.getByTestId('config-documento')
    expect(leitura).toHaveTextContent('historia.pdf')
    expect(leitura).toHaveTextContent('12')
    expect(leitura.querySelector('input, textarea')).toBeNull()
    expect(screen.queryByTestId('config-minutos')).not.toBeInTheDocument()
  })

  it('Duração: sem documento salva sem gerar o enredo e mostra o aviso', async () => {
    const user = userEvent.setup()
    await montar_aba({ documento_nome: null })
    const gatilho = screen.getByRole('combobox', { name: 'Duração média do episódio (minutos)' })
    expect(gatilho).toHaveTextContent('5')
    await user.click(gatilho)
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual(['3', '4', '5', '6', '7', '8', '9', '10'])
    await user.click(screen.getByRole('option', { name: '8' }))
    await user.click(screen.getByTestId('btn-salvar-config'))
    await waitFor(() => expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ max_min_episodio: 8 })))
    expect(api.gerar_enredo).not.toHaveBeenCalled()
    expect(await screen.findByTestId('aviso-duracao')).toHaveTextContent('A duração nova vale para os episódios ainda não gerados.')
  })

  it('Duração: com documento pede confirmação; cancelar não grava, confirmar grava e gera o enredo', async () => {
    const user = userEvent.setup()
    await montar_aba()
    await escolher(user, 'Duração média do episódio (minutos)', '8')
    await user.click(screen.getByTestId('btn-salvar-config'))
    expect(await screen.findByText('A divisão do documento em episódios muda com a duração. O plano e as cenas serão gerados de novo.')).toBeInTheDocument()
    await user.click(screen.getByTestId('cancelar-ideia'))
    expect(api.atualizar_projeto).not.toHaveBeenCalled()

    await user.click(screen.getByTestId('btn-salvar-config'))
    await user.click(await screen.findByTestId('confirmar-ideia'))
    await waitFor(() => expect(api.gerar_enredo).toHaveBeenCalledWith('p1'))
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ max_min_episodio: 8 }))
  })

  it('mostra o erro da API no formulário', async () => {
    api.atualizar_projeto.mockRejectedValue(new Error('Título inválido'))
    const user = userEvent.setup()
    await montar_aba()
    await user.click(screen.getByTestId('btn-salvar-config'))
    expect(await screen.findByTestId('erro-config-aba')).toHaveTextContent('Título inválido')
  })

  it('estilo e checkpoint: mostra o texto do checkpoint escolhido e grava o novo valor ao salvar', async () => {
    api.listar_modelos.mockResolvedValue([
      { id: 'a', nome: 'Modelo a', tipo: 'checkpoint', arquivo: 'a.safetensors', descricao: 'Texto do a', gatilho: '', estado: 'instalado' },
      { id: 'b', nome: 'Modelo b', tipo: 'checkpoint', arquivo: 'b.safetensors', descricao: 'Texto do b', gatilho: '', estado: 'instalado' },
    ])
    const user = userEvent.setup()
    await montar_aba()
    await abrir_avancado(user)
    await waitFor(() => expect(screen.getByTestId('select-checkpoint')).toHaveTextContent('Texto do a'))
    await escolher(user, 'Checkpoint', 'Modelo b')
    expect(screen.getByTestId('select-checkpoint')).toHaveTextContent('Texto do b')
    await user.click(screen.getByTestId('btn-salvar-config'))
    await waitFor(() => expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ checkpoint: 'b.safetensors' })))
  })
})
