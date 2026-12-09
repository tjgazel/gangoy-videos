// frontend-react · 6.8 · Episódio, parte 2 (cena): CardCenaEdicao, MidiaCena, AvancadoCena, SelecaoImagem e CampoBilingue.
// Reproduz testes/ui/card_cena_edicao.test.ts, midia_cena.test.ts, selecao_imagem.test.ts e campo_bilingue.test.ts.
// Sem teste próprio: avancado_cena (coberto pelos casos do card). O caso `traduzir_campo` do
// campo_bilingue.test.ts testa o cliente da API, que não mudou, e fica no teste do módulo `api`.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ traduzir_campo: vi.fn(), gerar_midia_cena: vi.fn() }))
vi.mock('@/api', async (original) => ({ ...(await original<object>()), ...api }))

import type { Cena } from '@/api'
import { legenda_no_tempo } from '@/componentes/episodio/legenda'
import { CampoBilingue } from '@/componentes/comum/campo_bilingue'
import { CardCenaEdicao, type CardCenaEdicaoProps } from '@/componentes/episodio/card_cena_edicao'
import { MidiaCena, type MidiaCenaProps } from '@/componentes/episodio/midia_cena'
import { SelecaoImagem, type SelecaoImagemProps } from '@/componentes/episodio/selecao_imagem'
import { reiniciar_fila, useFilaStore, type JobFila } from '@/stores/fila'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'

const MediaProto = (window as unknown as { HTMLMediaElement: { prototype: Record<string, () => unknown> } }).HTMLMediaElement.prototype

let erros: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  reiniciar_fila()
  reiniciar_projeto_atual()
  api.traduzir_campo.mockReset()
  api.gerar_midia_cena.mockReset()
  erros = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  // Fumaça: nenhum teste deixa console.error (warnings do React, chaves, props inválidas).
  expect(erros).not.toHaveBeenCalled()
  erros.mockRestore()
})

const job = (referencia: string, status: JobFila['status'], mensagem: string | null = null): JobFila => ({
  id: `j-${referencia}`, nome: 'x', gpu: null, prioridade: 'interativo', status, mensagem, sugestao: null, referencia, progresso: 40,
})

// ---------------------------------------------------------------- CampoBilingue
describe('CampoBilingue', () => {
  const BASE = 'cb'
  function montar_campo(props: Partial<React.ComponentProps<typeof CampoBilingue>> = {}) {
    const cb = { on_change_pt: vi.fn(), on_change_en: vi.fn(), on_traduzir: vi.fn() }
    const r = render(
      <CampoBilingue
        rotulo="Imagem" pt="um gato" en="a cat" pt_salvo="um gato" en_salvo="a cat" desatualizada={false}
        traduzindo={false} max={500} data_testid_base={BASE} {...cb} {...props}
      />,
    )
    return { ...r, ...cb }
  }
  const off = (id: string) => (screen.getByTestId(`${BASE}-${id}`) as HTMLButtonElement).disabled

  it('emite on_change_pt e on_change_en ao editar os dois campos', async () => {
    const user = userEvent.setup()
    const { on_change_pt, on_change_en } = montar_campo({ pt: '', en: '', pt_salvo: '', en_salvo: '' })
    await user.type(screen.getByTestId(`${BASE}-pt`), 'x')
    await user.type(screen.getByTestId(`${BASE}-en`), 'y')
    expect(on_change_pt).toHaveBeenCalledWith('x')
    expect(on_change_en).toHaveBeenCalledWith('y')
  })

  it('rótulos acessíveis e limite de caracteres', () => {
    montar_campo()
    expect(screen.getByLabelText('Imagem · Português')).toBe(screen.getByTestId(`${BASE}-pt`))
    expect(screen.getByLabelText('Imagem · Inglês (vai para a IA)')).toBe(screen.getByTestId(`${BASE}-en`))
    expect(screen.getByTestId(`${BASE}-pt`)).toHaveAttribute('maxlength', '500')
    expect(screen.getByText('7 / 500')).toBeInTheDocument()
  })

  it('habilita os botões quando salvo e preenchido e emite a direção', async () => {
    const user = userEvent.setup()
    const { on_traduzir } = montar_campo()
    expect(off('pt-en')).toBe(false)
    expect(off('en-pt')).toBe(false)
    await user.click(screen.getByTestId(`${BASE}-pt-en`))
    await user.click(screen.getByTestId(`${BASE}-en-pt`))
    expect(on_traduzir.mock.calls).toEqual([['pt_en'], ['en_pt']])
  })

  it('desabilita com edição não salva e mostra "Salve para traduzir"', () => {
    montar_campo({ pt: 'um gato preto' })
    expect(off('pt-en')).toBe(true)
    expect(off('en-pt')).toBe(true)
    expect(screen.getByText('Salve para traduzir')).toBeInTheDocument()
  })

  it('trata null e vazio como iguais (sem edição) e desabilita com origem vazia', () => {
    const a = montar_campo({ pt: '', pt_salvo: null })
    expect(screen.queryByText('Salve para traduzir')).not.toBeInTheDocument()
    expect(off('pt-en')).toBe(true)
    expect(off('en-pt')).toBe(false)
    a.unmount()
    montar_campo({ en: null, en_salvo: '' })
    expect(off('en-pt')).toBe(true)
    expect(off('pt-en')).toBe(false)
  })

  it('traduzindo mostra "Traduzindo…" e desabilita os dois botões', () => {
    montar_campo({ traduzindo: true })
    expect(screen.getByTestId(`${BASE}-traduzindo`)).toHaveTextContent('Traduzindo…')
    expect(off('pt-en')).toBe(true)
    expect(off('en-pt')).toBe(true)
  })

  it('desatualizada mostra o aviso, exceto enquanto traduz', () => {
    const a = montar_campo({ desatualizada: true })
    expect(screen.getByTestId(`${BASE}-desatualizada`)).toHaveTextContent('Tradução desatualizada')
    a.unmount()
    montar_campo({ desatualizada: true, traduzindo: true })
    expect(screen.queryByTestId(`${BASE}-desatualizada`)).not.toBeInTheDocument()
  })
})

// ---------------------------------------------------------------- SelecaoImagem
describe('SelecaoImagem', () => {
  const catalogo = [
    { id: 'sdxl', nome: 'SDXL Base', tipo: 'checkpoint', arquivo: 'sdxl.safetensors', descricao: 'Modelo geral, versátil.', gatilho: '', estado: 'instalado' },
    { id: 'realvis', nome: 'RealVisXL', tipo: 'checkpoint', arquivo: 'realvis.safetensors', descricao: 'Fotorrealismo.', gatilho: '', estado: 'instalado' },
    { id: 'anime', nome: 'Anime', tipo: 'lora', arquivo: 'anime.safetensors', descricao: 'Traço de anime.', licenca: 'MIT', gatilho: 'anime_style', estado: 'instalado' },
  ] as unknown as SelecaoImagemProps['catalogo']

  function montar_sel(props: Partial<SelecaoImagemProps> = {}) {
    const cb = { on_estilo: vi.fn(), on_checkpoint: vi.fn() }
    const base: SelecaoImagemProps = {
      estilo: null, checkpoint: 'sdxl.safetensors', loras: ['anime.safetensors', 'meu_estilo.safetensors'], catalogo, ...cb,
    }
    const r = render(<MemoryRouter><SelecaoImagem {...base} {...props} /></MemoryRouter>)
    return { ...r, ...cb, rerender_com: (p: Partial<SelecaoImagemProps>) => r.rerender(<MemoryRouter><SelecaoImagem {...base} {...p} /></MemoryRouter>) }
  }
  const texto = (id: string) => screen.getByTestId(id).textContent ?? ''

  it('Descrição muda com a escolha', () => {
    const { rerender_com } = montar_sel()
    expect(texto('select-checkpoint')).toContain('Modelo geral, versátil.')
    rerender_com({ checkpoint: 'realvis.safetensors' })
    expect(texto('select-checkpoint')).toContain('Fotorrealismo.')
    expect(texto('select-checkpoint')).not.toContain('Modelo geral')
  })

  it('emite on_checkpoint ao trocar', async () => {
    const user = userEvent.setup()
    const { on_checkpoint } = montar_sel()
    await user.click(screen.getByRole('combobox', { name: 'Checkpoint' }))
    await user.click(await screen.findByRole('option', { name: 'RealVisXL' }))
    expect(on_checkpoint).toHaveBeenCalledWith('realvis.safetensors')
  })

  it('Sem estilo', () => {
    montar_sel()
    expect(texto('select-estilo')).toContain('Sem estilo: a imagem usa só o checkpoint.')
  })

  it('LoRA do usuário', () => {
    montar_sel({ estilo: 'meu_estilo.safetensors' })
    expect(texto('select-estilo')).toContain('LoRA adicionada por você, sem descrição.')
  })

  it('LoRA do catálogo mostra descrição, licença e gatilho', () => {
    montar_sel({ estilo: 'anime.safetensors' })
    expect(texto('select-estilo')).toContain('Traço de anime.')
    expect(texto('select-estilo')).toContain('Licença: MIT · Palavra-gatilho: anime_style')
  })

  it('estilo do catálogo aparece pelo nome; LoRA do usuário, pelo arquivo; escolher "Sem estilo" emite null', async () => {
    const user = userEvent.setup()
    const { on_estilo } = montar_sel({ estilo: 'anime.safetensors' })
    await user.click(screen.getByRole('combobox', { name: 'Estilo' }))
    expect(await screen.findByRole('option', { name: 'Anime' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'meu_estilo.safetensors' })).toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Sem estilo' }))
    expect(on_estilo).toHaveBeenCalledWith(null)
  })

  it('sem checkpoint instalado mostra o aviso com o link', () => {
    montar_sel({ catalogo: [], checkpoint: null })
    expect(screen.getByTestId('aviso-sem-checkpoint')).toBeInTheDocument()
    expect(screen.getByTestId('link-modelos')).toHaveAttribute('href', '/sistema')
    expect(screen.getByRole('combobox', { name: 'Checkpoint' })).toBeDisabled()
  })
})

// ---------------------------------------------------------------- MidiaCena
describe('MidiaCena', () => {
  const render_ok = {
    ordem: 2, imagem: true, imagem_atualizada_em: 111, video: true, video_url: '/api/midia/p1/cena_2/video.mp4?v=5',
    imagem_desatualizada: false, video_desatualizado: false,
  }
  const voz_ok = { ordem: 2, status: 'concluido', audio: true, atualizado_em: '2026-01-01T00:00:00.000Z', desatualizada: false }

  function montar(extra: Partial<MidiaCenaProps> = {}) {
    return render(
      <MidiaCena
        projeto_id="p1" ordem={2} estado_render={render_ok as never} estado_voz={voz_ok as never}
        voz_usada="Ana" audio_exigido {...extra}
      />,
    )
  }
  const id = (t: string) => screen.getByTestId(t)
  const sem = (t: string) => expect(screen.queryByTestId(t)).not.toBeInTheDocument()

  it('Card com tudo: vídeo com preload none e poster, áudio com o nome da voz', () => {
    montar()
    const v = id('midia-video')
    expect(v).toHaveAttribute('preload', 'none')
    expect(v.getAttribute('poster')).toContain('cena_2/imagem.png')
    sem('midia-imagem')
    const a = id('midia-audio')
    expect(a.querySelector('audio')).toHaveAttribute('preload', 'none')
    expect(a).toHaveTextContent('Ana')
  })

  it('Sem vídeo: mostra a imagem', () => {
    montar({ estado_render: { ...render_ok, video: false, video_url: null } as never })
    sem('midia-video')
    expect(id('midia-imagem').getAttribute('src')).toContain('cena_2/imagem.png')
  })

  it('sem imagem e sem vídeo: espaço vazio', () => {
    montar({ estado_render: { ...render_ok, video: false, video_url: null, imagem: false, imagem_atualizada_em: null } as never })
    expect(id('midia-vazio')).toHaveTextContent('Sem imagem')
  })

  it('voz: "Sem fala" sem áudio exigido e "Sem voz" quando falta o áudio', () => {
    const a = montar({ audio_exigido: false, estado_voz: { ...voz_ok, audio: false } as never })
    expect(screen.getByText('Sem fala')).toBeInTheDocument()
    a.unmount()
    montar({ estado_voz: { ...voz_ok, audio: false } as never })
    expect(screen.getByText('Sem voz')).toBeInTheDocument()
    sem('midia-audio')
  })

  it('selos de desatualizado', () => {
    montar({
      estado_render: { ...render_ok, imagem_desatualizada: true, video_desatualizado: true } as never,
      estado_voz: { ...voz_ok, desatualizada: true } as never,
    })
    expect(screen.getByText('Voz desatualizada')).toBeInTheDocument()
    expect(screen.getByText('Imagem desatualizada')).toBeInTheDocument()
    expect(screen.getByText('Vídeo desatualizado')).toBeInTheDocument()
  })

  it('job ativo na fila: "Gerando imagem" com progresso', () => {
    montar()
    act(() => { useFilaStore.getState().aplicar(job('imagem:p1:cena_2', 'executando')) })
    expect(screen.getByText('Gerando imagem')).toBeInTheDocument()
    expect(id('progresso-percentual')).toHaveTextContent('40')
  })

  it('selo de erro com a mensagem do job com erro', () => {
    montar()
    act(() => { useFilaStore.getState().aplicar(job('voz:p1:cena_2', 'erro', 'TTS fora do ar')) })
    expect(id('midia-erro')).toHaveTextContent('Erro')
    expect(id('midia-erro')).toHaveTextContent('TTS fora do ar')
  })

  describe('prévia com voz e legenda', () => {
    const legendas = [{ inicio: 0, fim: 4.5, texto: 'Primeira' }, { inicio: 4.5, fim: 9, texto: 'Segunda\nlinha' }]
    const previa = (extra: Record<string, unknown> = {}) => ({
      ordem: 2, duracao_s: 9, video_url: '/v.mp4', imagem_url: '/i.png', audio_url: '/a.wav', legendas, ...extra,
    }) as never

    it('legenda_no_tempo escolhe pelo intervalo', () => {
      expect(legenda_no_tempo(legendas, 0)).toBe('Primeira')
      expect(legenda_no_tempo(legendas, 4.5)).toBe('Segunda\nlinha')
      expect(legenda_no_tempo(legendas, 9)).toBe('')
    })

    it('com a prévia, não mostra o áudio à parte nem os selos por tipo (o card tem o selo único)', () => {
      montar({ previa: previa(), estado_render: { ...render_ok, imagem_desatualizada: true, video_desatualizado: true } as never })
      sem('midia-audio')
      sem('selo-imagem-desatualizada')
      sem('selo-video-desatualizado')
    })

    it('Legenda no tempo: em t=5 mostra a segunda', () => {
      montar({ previa: previa() })
      const a = id('previa-audio')
      Object.defineProperty(a, 'currentTime', { value: 5, configurable: true })
      fireEvent.timeUpdate(a)
      expect(id('legenda-cena')).toHaveTextContent('Segunda')
    })

    it('play dá play no vídeo e no áudio', async () => {
      const user = userEvent.setup()
      const play = vi.spyOn(MediaProto, 'play').mockResolvedValue(undefined)
      const pause = vi.spyOn(MediaProto, 'pause').mockImplementation(() => {})
      montar({ previa: previa() })
      await user.click(id('play-cena'))
      expect(play).toHaveBeenCalledTimes(2)
      await user.click(id('play-cena'))
      expect(pause).toHaveBeenCalledTimes(2)
      play.mockRestore()
      pause.mockRestore()
    })

    it('sem áudio mostra a fala inteira', () => {
      montar({ previa: previa({ audio_url: null, legendas: [] }), fala: 'Fala inteira da cena' })
      expect(id('legenda-cena')).toHaveTextContent('Fala inteira da cena')
      sem('previa-audio')
    })
  })
})

// ---------------------------------------------------------------- CardCenaEdicao
describe('CardCenaEdicao', () => {
  const cena = {
    id: 'c1', projeto_id: 'p1', ordem: 2, descricao: 'Uma ponte', texto_fala: 'Olá, mundo', falante: 'narrador',
    duracao_s: 4, prompt_visual: 'a bridge at dawn', prompt_visual_pt: 'uma ponte ao amanhecer',
    prompt_movimento: 'slow pan', prompt_movimento_pt: 'giro lento', seed: '1', criado_em: 0, episodio: 1,
  } as unknown as Cena
  const estado_ok = { voz: 'pronta', imagem: 'pronta', video: 'pronta' } as const

  function montar(extra: Partial<CardCenaEdicaoProps> = {}) {
    const cb = { on_salvar: vi.fn(), on_gerar: vi.fn(), on_pedir_ia: vi.fn() }
    const base: CardCenaEdicaoProps = { cena, falantes: ['narrador', 'Ana'], imagem_url: null, estado: estado_ok, ...cb }
    const r = render(<CardCenaEdicao {...base} {...extra} />)
    return { ...r, ...cb, rerender_com: (p: Partial<CardCenaEdicaoProps>) => r.rerender(<CardCenaEdicao {...base} {...p} />) }
  }
  const botao = (t: string) => screen.getByTestId(t) as HTMLButtonElement
  const sem = (t: string) => expect(screen.queryByTestId(t)).not.toBeInTheDocument()
  const fala = () => screen.getByTestId('campo-fala') as HTMLTextAreaElement
  async function abrir_avancado(user: ReturnType<typeof userEvent.setup>) {
    await user.click(within(screen.getByTestId('avancado')).getByText('Avançado'))
  }
  const trocar_fala = (valor: string) => fireEvent.change(fala(), { target: { value: valor } })
  const mudar = (t: string, valor: string) => fireEvent.change(screen.getByTestId(t), { target: { value: valor } })

  it('card recolhido: player, fala, falante e ações à vista; pares de prompt só em "Avançado"', async () => {
    const user = userEvent.setup()
    montar({ estado_render_cena: { ordem: 2, imagem: true, video: true } as never, previa: null })
    expect(fala()).toBeInTheDocument()
    expect(screen.getByTestId('campo-falante')).toBeInTheDocument()
    expect(botao('btn-gerar-cena')).toBeInTheDocument()
    expect(botao('btn-pedir-ia')).toBeInTheDocument()
    sem('cena-2-visual-pt')
    await abrir_avancado(user)
    expect(screen.getByTestId('cena-2-visual-pt')).toBeInTheDocument()
  })

  it('sem mídia: mostra a imagem da prop ou "Sem imagem"', () => {
    const a = montar({ imagem_url: '/img.png' })
    expect(screen.getByTestId('cena-imagem')).toHaveAttribute('src', '/img.png')
    a.unmount()
    montar()
    expect(screen.getByTestId('cena-sem-imagem')).toHaveTextContent('Sem imagem')
  })

  it('selo único: voz pronta + imagem desatualizada mostra só "Desatualizada"', () => {
    montar({ estado: { ...estado_ok, imagem: 'desatualizada' } })
    const selos = screen.getAllByTestId('estado-cena')
    expect(selos).toHaveLength(1)
    expect(selos[0]).toHaveTextContent('Desatualizada')
    sem('estado-voz')
  })

  it('selo: erro com mensagem, gerando com progresso e falta gerar', () => {
    const a = montar({ estado: { ...estado_ok, video: 'pendente' }, erro: 'GPU sem memória' })
    expect(screen.getByTestId('estado-cena')).toHaveTextContent('GPU sem memória')
    a.unmount()
    const b = montar({ estado: { ...estado_ok, video: 'gerando' }, progresso: 40 })
    expect(screen.getByTestId('estado-cena')).toHaveTextContent('Gerando')
    expect(screen.getByTestId('estado-cena')).toHaveTextContent('40')
    b.unmount()
    montar({ estado: { ...estado_ok, video: 'pendente' } })
    expect(screen.getByTestId('estado-cena')).toHaveTextContent('Falta gerar')
  })

  it('"Gerar cena" gera o que falta, sem refazer, e aplica os jobs na fila', async () => {
    const user = userEvent.setup()
    api.gerar_midia_cena.mockResolvedValue({
      jobs: [{ id: 'jg', nome: 'x', gpu: null, prioridade: 'interativo', status: 'pendente', mensagem: null, sugestao: null, referencia: 'video:p1:cena:2' }],
    })
    montar({ estado: { ...estado_ok, video: 'pendente' } })
    expect(botao('btn-gerar-cena')).toHaveTextContent('Gerar cena')
    await user.click(botao('btn-gerar-cena'))
    await waitFor(() => expect(useFilaStore.getState().jobs.some((j) => j.id === 'jg')).toBe(true))
    expect(api.gerar_midia_cena).toHaveBeenCalledWith('p1', 2, undefined)
  })

  it('tudo em dia: "Gerar de novo" pede confirmação; confirmar refaz, cancelar não chama', async () => {
    const user = userEvent.setup()
    api.gerar_midia_cena.mockResolvedValue({ jobs: [] })
    montar()
    expect(botao('btn-gerar-cena')).toHaveTextContent('Gerar de novo')
    await user.click(botao('btn-gerar-cena'))
    await user.click(await screen.findByTestId('cancelar-refazer'))
    expect(api.gerar_midia_cena).not.toHaveBeenCalled()
    await user.click(botao('btn-gerar-cena'))
    await user.click(await screen.findByTestId('confirmar-refazer'))
    await waitFor(() => expect(api.gerar_midia_cena).toHaveBeenCalledWith('p1', 2, true))
  })

  it('"Gerar cena" fica desabilitado com edição não salva e mostra "Salve para gerar"', () => {
    montar({ estado: { ...estado_ok, video: 'pendente' } })
    trocar_fala('mudou')
    expect(botao('btn-gerar-cena')).toBeDisabled()
    expect(botao('btn-gerar-cena')).toHaveTextContent('Salve para gerar')
  })

  it('duração: opções vão de duracao_min a duracao_max', async () => {
    const user = userEvent.setup()
    montar({ duracao_min: 3, duracao_max: 12 })
    await abrir_avancado(user)
    await user.click(screen.getByTestId('campo-duracao'))
    const opcoes = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(opcoes).toEqual(['3', '4', '5', '6', '7', '8', '9', '10', '11', '12'])
  })

  it('cena sem fala gravada como texto vazio não conta como alterada', () => {
    montar({ cena: { ...cena, texto_fala: '', falante: '', prompt_visual: '' } as Cena, estado: { ...estado_ok, voz: 'sem_fala' } })
    expect(botao('btn-salvar')).toBeDisabled()
    sem('dica-salvar')
  })

  it('salvar emite só os campos mudados', async () => {
    const user = userEvent.setup()
    const { on_salvar } = montar()
    expect(botao('btn-salvar')).toBeDisabled()
    trocar_fala('nova')
    await user.click(botao('btn-salvar'))
    expect(on_salvar.mock.calls[0][0]).toEqual({ texto_fala: 'nova' })
  })

  it('fala apagada vira null', async () => {
    const user = userEvent.setup()
    const { on_salvar } = montar()
    trocar_fala('')
    await user.click(botao('btn-salvar'))
    expect(on_salvar.mock.calls[0][0]).toEqual({ texto_fala: null })
  })

  it('trocar o falante emite só o falante', async () => {
    const user = userEvent.setup()
    const { on_salvar } = montar()
    await user.click(screen.getByRole('combobox', { name: 'Falante' }))
    await user.click(await screen.findByRole('option', { name: 'Ana' }))
    await user.click(botao('btn-salvar'))
    expect(on_salvar.mock.calls[0][0]).toEqual({ falante: 'Ana' })
  })

  it('botões de gerar emitem o tipo', async () => {
    const user = userEvent.setup()
    const { on_gerar, on_pedir_ia } = montar({ estado: { voz: 'pendente', imagem: 'pronta', video: 'pendente' } })
    await abrir_avancado(user)
    await user.click(botao('btn-gerar-voz'))
    await user.click(botao('btn-gerar-imagem'))
    await user.click(botao('btn-gerar-video'))
    expect(on_gerar.mock.calls.map((c) => c[0])).toEqual(['voz', 'imagem', 'video'])
    await user.click(botao('btn-pedir-ia'))
    expect(on_pedir_ia).toHaveBeenCalledTimes(1)
  })

  it('"Gerar voz" fica desabilitado com alteração não salva e com sem_fala', async () => {
    const user = userEvent.setup()
    const a = montar()
    await abrir_avancado(user)
    expect(botao('btn-gerar-voz')).toBeEnabled()
    trocar_fala('outra')
    expect(botao('btn-gerar-voz')).toBeDisabled()
    a.unmount()
    montar({ estado: { ...estado_ok, voz: 'sem_fala' } })
    await abrir_avancado(user)
    expect(botao('btn-gerar-voz')).toBeDisabled()
  })

  it('"Gerar vídeo" fica desabilitado com a imagem pendente', async () => {
    const user = userEvent.setup()
    montar({ estado: { ...estado_ok, imagem: 'pendente' } })
    await abrir_avancado(user)
    expect(botao('btn-gerar-video')).toBeDisabled()
  })

  it('re-sincroniza quando a cena da prop muda', () => {
    const { rerender_com } = montar()
    trocar_fala('rascunho')
    rerender_com({ cena: { ...cena, texto_fala: 'da IA' } as Cena })
    expect(fala().value).toBe('da IA')
    expect(botao('btn-salvar')).toBeDisabled()
  })

  it('mostra os pares "Imagem" e "Movimento" e salva os quatro campos alterados', async () => {
    const user = userEvent.setup()
    const { on_salvar } = montar()
    await abrir_avancado(user)
    for (const base of ['cena-2-visual', 'cena-2-movimento']) {
      expect(screen.getByTestId(`${base}-pt`)).toBeInTheDocument()
      expect(screen.getByTestId(`${base}-en`)).toBeInTheDocument()
    }
    expect(screen.getByText('Imagem · Português')).toBeInTheDocument()
    expect(screen.getByText('Movimento · Inglês (vai para a IA)')).toBeInTheDocument()
    mudar('cena-2-visual-pt', 'pt v')
    mudar('cena-2-visual-en', 'en v')
    mudar('cena-2-movimento-pt', 'pt m')
    mudar('cena-2-movimento-en', 'en m')
    await user.click(botao('btn-salvar'))
    expect(on_salvar.mock.calls[0][0]).toEqual({
      prompt_visual_pt: 'pt v', prompt_visual: 'en v', prompt_movimento_pt: 'pt m', prompt_movimento: 'en m',
    })
  })

  it('"Traduzir →" fica desabilitado com edição não salva e, salvo, chama traduzir_campo', async () => {
    const user = userEvent.setup()
    api.traduzir_campo.mockResolvedValue({ jobs: [{ id: 'j1', referencia: 'traducao:p1:cena:2:visual' }] })
    montar()
    await abrir_avancado(user)
    const btn = () => botao('cena-2-visual-pt-en')
    expect(btn()).toBeEnabled()
    mudar('cena-2-visual-pt', 'editado')
    expect(btn()).toBeDisabled()
    mudar('cena-2-visual-pt', 'uma ponte ao amanhecer')
    await user.click(btn())
    expect(api.traduzir_campo).toHaveBeenCalledWith('p1', { alvo: 'cena', chave: 2, campo: 'visual', direcao: 'pt_en' })
  })

  it('job de tradução ativo da cena marca o par como "traduzindo"', async () => {
    const user = userEvent.setup()
    montar()
    await abrir_avancado(user)
    act(() => {
      useFilaStore.getState().aplicar({
        id: 'j2', nome: 'traduzir_campo', gpu: null, prioridade: 'interativo', status: 'executando',
        mensagem: null, sugestao: null, referencia: 'traducao:p1:cena:2:movimento',
      })
    })
    expect(screen.getByTestId('cena-2-movimento-traduzindo')).toBeInTheDocument()
    sem('cena-2-visual-traduzindo')
  })

  it('Rui sem voz: gerar cena, voz e vídeo desativados com o motivo; imagem ativa', async () => {
    const user = userEvent.setup()
    montar({ estado: { ...estado_ok, video: 'pendente' } })
    act(() => {
      useProjetoAtualStore.setState({
        projeto: { id: 'p1', modo_voz: 'personagens' } as never,
        personagens: [{ id: 'r', nome: 'Rui', voz: null }] as never,
      })
    })
    expect(botao('btn-gerar-cena')).toBeDisabled()
    await abrir_avancado(user)
    expect(botao('btn-gerar-voz')).toBeDisabled()
    expect(botao('btn-gerar-video')).toBeDisabled()
    expect(botao('btn-gerar-imagem')).toBeEnabled()
    expect(screen.getAllByTitle('Falta voz para: Rui').length).toBeGreaterThan(0)
  })

  it('fumaça: o texto visível não vaza atributos', () => {
    const { container } = montar()
    expect(container.textContent).not.toMatch(/title=|data-testid=/)
  })
})
