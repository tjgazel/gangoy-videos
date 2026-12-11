// frontend-react · 6.1 · Nova série: tela (wizard), passos Ideia e Técnica e cards de visual
// (porte de testes/ui/novo_projeto.test.ts, passo_ideia.test.ts, passo_tecnica.test.ts e cards_visual.test.ts).
import { useState } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  criar_projeto: vi.fn(),
  criar_personagem: vi.fn(),
  gerar_enredo: vi.fn(),
  extrair_fatos: vi.fn(),
  enviar_documento: vi.fn(),
  analisar_documento: vi.fn(),
  listar_modelos_ollama: vi.fn(),
  listar_formatos: vi.fn(),
  listar_visuais: vi.fn(),
  instalar_kit: vi.fn(),
  listar_kits: vi.fn(),
  ler_canal: vi.fn(),
}))
vi.mock('@/api', async (original) => ({ ...(await original<typeof import('@/api')>()), ...api }))

// Valores extras que os stubs dos passos entregam (documento e minutos), por teste.
const extra = vi.hoisted(() => ({
  ideia: {} as Record<string, unknown>, tecnica: {} as Record<string, unknown>, formato: {} as Record<string, unknown>,
}))

// Passos trocados por stubs que já entregam valores válidos (cada passo tem teste próprio mais abaixo).
vi.mock('@/componentes/serie/nova/passo_formato', async () => {
  const React = await import('react')
  return {
    PassoFormato: (p: { on_change: (v: unknown) => void; on_valido: (v: boolean) => void }) => {
      React.useEffect(() => {
        p.on_change({ id: 'pronto:ficcao', nome: 'Ficção', dados: { forma: { duracao_min: 5 } }, ...extra.formato })
        p.on_valido(true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])
      return React.createElement('div', { 'data-testid': 'passo-formato' })
    },
  }
})
vi.mock('@/componentes/serie/nova/passo_ideia', async () => {
  const React = await import('react')
  return {
    PassoIdeia: (p: { valor: unknown; on_change: (v: unknown) => void; on_valido: (v: boolean) => void }) => {
      React.useEffect(() => {
        p.on_change({ titulo: 'Lenda', lore: 'Um mundo.', sementes: ['Ana', 'Beto'], documento: null, ...extra.ideia })
        p.on_valido(true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])
      return React.createElement('div', { 'data-testid': 'passo-ideia' },
        React.createElement('button', {
          'data-testid': 'remover-sementes',
          onClick: () => p.on_change({ ...(p.valor as object), sementes: [] }),
        }))
    },
  }
})
vi.mock('@/componentes/serie/nova/passo_tecnica', async () => {
  const React = await import('react')
  return {
    PassoTecnica: (p: { modo_voz: string; on_change: (v: unknown) => void; on_modo_voz: (v: string) => void; on_valido: (v: boolean) => void }) => {
      React.useEffect(() => {
        p.on_change({ resolucao: '1080p', visual: 'animacao_3d', ...extra.tecnica })
        p.on_valido(true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])
      return React.createElement('div', { 'data-testid': 'passo-tecnica' },
        React.createElement('span', { 'data-testid': 'campo-vozes' }, p.modo_voz === 'personagens' ? 'Uma voz por personagem' : 'Um narrador'),
        React.createElement('button', { 'data-testid': 'escolher-narrador', onClick: () => p.on_modo_voz('narrado') }))
    },
  }
})

import { FORMATO_FICCAO } from '../../../backend/formatos/prontos'
import NovoProjeto from '@/telas/novo_projeto'
import { CardsVisual } from '@/componentes/serie/cards_visual'
import { estado_inicial_canais, useCanaisStore } from '@/stores/canais'
import { reiniciar_fila, useFilaStore } from '@/stores/fila'
import type { Ideia, Tecnica } from '@/componentes/serie/nova/tipos'

type Usuario = ReturnType<typeof userEvent.setup>

let erro_console: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erro_console = vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.values(api).forEach((f) => f.mockReset())
  extra.ideia = {}
  extra.tecnica = {}
  extra.formato = {}
  useCanaisStore.setState(estado_inicial_canais)
  reiniciar_fila()
})
afterEach(() => {
  expect(erro_console).not.toHaveBeenCalled()
  erro_console.mockRestore()
})

// Texto da tela sem vazar atributos (`title=`, `data-testid=`) para o conteúdo.
function sem_vazamento() {
  expect(document.body.textContent).not.toContain('title=')
  expect(document.body.textContent).not.toContain('data-testid=')
}

// ---------------------------------------------------------------- tela (novo_projeto)

function abrir(canal = 'c1') {
  const router = createMemoryRouter(
    [
      { path: '/canais', element: <div data-testid="pagina-canais" /> },
      { path: '/canais/:id/series', element: <div data-testid="pagina-series" /> },
      { path: '/canais/:id/series/nova', element: <NovoProjeto /> },
      { path: '/projetos/:id/roteiro', element: <div data-testid="pagina-roteiro" /> },
      { path: '/projetos/:id/plano', element: <div data-testid="pagina-plano" /> },
    ],
    { initialEntries: [`/canais/${canal}/series/nova`] },
  )
  render(<RouterProvider router={router} />)
  return router
}

async function preencher_e_criar(user: Usuario) {
  await user.click(await screen.findByTestId('btn-continuar')) // Formato → Ideia
  await user.click(await screen.findByTestId('btn-continuar')) // Ideia → Técnica
  await user.click(await screen.findByTestId('btn-criar'))
}

describe('novo_projeto (tela)', () => {
  beforeEach(() => {
    api.criar_projeto.mockResolvedValue({ id: 'p9' })
    api.criar_personagem.mockResolvedValue({})
    api.gerar_enredo.mockResolvedValue({ jobs: [{ id: 'j1', referencia: 'enredo:p9:final' }] })
    api.extrair_fatos.mockResolvedValue({ jobs: [{ id: 'j2', referencia: 'fatos:p9' }] })
    api.ler_canal.mockImplementation(async (id: string) => {
      if (id !== 'c1') throw Object.assign(new Error('Canal não encontrado.'), { status: 404 })
      return { id: 'c1', nome: 'Gangoy Bíblia', referencias: [] }
    })
  })

  it('mostra o nome do canal no topo do wizard e o Voltar leva às séries do canal', async () => {
    abrir()
    expect(await screen.findByRole('heading', { level: 1, name: 'Nova série em Gangoy Bíblia' })).toBeInTheDocument()
    expect(api.ler_canal).toHaveBeenCalledWith('c1')
    expect(screen.getByTestId('btn-voltar')).toHaveAttribute('href', '/canais/c1/series')
    sem_vazamento()
  })

  it('canal inexistente: mensagem e link de volta para /canais, sem wizard', async () => {
    abrir('nao-existe')
    expect(await screen.findByTestId('canal-inexistente')).toHaveTextContent('Canal não encontrado')
    expect(screen.getByTestId('link-canais')).toHaveAttribute('href', '/canais')
    expect(screen.queryByTestId('wizard-novo-projeto')).not.toBeInTheDocument()
    expect(api.criar_projeto).not.toHaveBeenCalled()
  })

  it('Wizard cria e abre o roteiro: projeto com canal_id da rota, sem num_cenas/duracao_cena_s, 2 sementes só com nome, enredo e navegação', async () => {
    const user = userEvent.setup()
    const router = abrir()
    await preencher_e_criar(user)
    await waitFor(() => expect(router.state.location.pathname).toBe('/projetos/p9/roteiro'))

    expect(api.criar_projeto).toHaveBeenCalledTimes(1)
    const corpo = api.criar_projeto.mock.calls[0][0]
    expect(corpo).toMatchObject({
      canal_id: 'c1', titulo: 'Lenda', resolucao: '1080p', visual: 'animacao_3d', formato_id: 'pronto:ficcao', modo_documento: 'resumo',
    })
    expect(corpo).not.toHaveProperty('max_min_episodio')
    expect(corpo).not.toHaveProperty('modelo')
    expect(corpo).not.toHaveProperty('estilo')
    expect(corpo).not.toHaveProperty('checkpoint')
    expect(corpo).not.toHaveProperty('num_cenas')
    expect(corpo).not.toHaveProperty('duracao_cena_s')

    expect(api.criar_personagem).toHaveBeenCalledTimes(2)
    expect(api.criar_personagem).toHaveBeenNthCalledWith(1, 'p9', { nome: 'Ana' })
    expect(api.criar_personagem).toHaveBeenNthCalledWith(2, 'p9', { nome: 'Beto' })
    expect(api.gerar_enredo).toHaveBeenCalledWith('p9')
    // ordem: projeto → personagens → enredo
    expect(api.criar_projeto.mock.invocationCallOrder[0]).toBeLessThan(api.criar_personagem.mock.invocationCallOrder[0])
    expect(api.criar_personagem.mock.invocationCallOrder[1]).toBeLessThan(api.gerar_enredo.mock.invocationCallOrder[0])
  })

  it('falha em gerar_enredo ainda navega ao roteiro', async () => {
    api.gerar_enredo.mockRejectedValue(new Error('Ollama fora'))
    const user = userEvent.setup()
    const router = abrir()
    await preencher_e_criar(user)
    await waitFor(() => expect(router.state.location.pathname).toBe('/projetos/p9/roteiro'))
  })

  it('falha numa semente ainda enfileira o enredo e navega', async () => {
    api.criar_personagem.mockRejectedValueOnce(new Error('falhou'))
    const user = userEvent.setup()
    const router = abrir()
    await preencher_e_criar(user)
    await waitFor(() => expect(router.state.location.pathname).toBe('/projetos/p9/roteiro'))
    expect(api.gerar_enredo).toHaveBeenCalledWith('p9')
  })

  it('falha em criar_projeto mostra o erro e não navega', async () => {
    api.criar_projeto.mockRejectedValue(new Error('Título duplicado'))
    const user = userEvent.setup()
    const router = abrir()
    await preencher_e_criar(user)
    expect(await screen.findByTestId('alerta-erro')).toHaveTextContent('Título duplicado')
    expect(api.gerar_enredo).not.toHaveBeenCalled()
    expect(router.state.location.pathname).toBe('/canais/c1/series/nova')
  })

  it('Wizard com documento: formato Documental narrado, documento enviado antes do enredo e rota ao roteiro', async () => {
    const arquivo = new File(['# História'], 'historia.md', { type: 'text/markdown' })
    extra.ideia = { documento: arquivo, modo_documento: 'integral' }
    extra.formato = { id: 'pronto:documental', nome: 'Documental narrado', dados: { forma: { duracao_min: 8 } } }
    api.enviar_documento.mockResolvedValue({ nome: 'historia.md', caracteres: 10 })
    const user = userEvent.setup()
    const router = abrir()
    await preencher_e_criar(user)
    await waitFor(() => expect(router.state.location.pathname).toBe('/projetos/p9/roteiro'))

    expect(api.criar_projeto.mock.calls[0][0]).toMatchObject({ formato_id: 'pronto:documental' })
    expect(api.enviar_documento).toHaveBeenCalledWith('p9', arquivo)
    expect(api.criar_projeto.mock.invocationCallOrder[0]).toBeLessThan(api.enviar_documento.mock.invocationCallOrder[0])
    expect(api.enviar_documento.mock.invocationCallOrder[0]).toBeLessThan(api.gerar_enredo.mock.invocationCallOrder[0])
  })

  it('PDF com intervalo e modo', async () => {
    const arquivo = new File(['%PDF'], 'livro.pdf', { type: 'application/pdf' })
    extra.ideia = { documento: arquivo, pagina_inicio: '5', pagina_fim: '52', modo_documento: 'resumo', nivel_resumo: 'detalhado' }
    api.enviar_documento.mockResolvedValue({ nome: 'livro.pdf', caracteres: 10 })
    const user = userEvent.setup()
    const router = abrir()
    await preencher_e_criar(user)
    await waitFor(() => expect(router.state.location.pathname).toBe('/projetos/p9/plano'))

    expect(api.criar_projeto.mock.calls[0][0]).toMatchObject({ modo_documento: 'resumo', nivel_resumo: 'detalhado' })
    expect(api.enviar_documento).toHaveBeenCalledWith('p9', arquivo, { pagina_inicio: '5', pagina_fim: '52' })
  })

  it('Resumo fiel: extrai os fatos (sem gerar o enredo) e abre o Plano', async () => {
    const arquivo = new File(['%PDF'], 'livro.pdf', { type: 'application/pdf' })
    extra.ideia = { documento: arquivo }
    api.enviar_documento.mockResolvedValue({ nome: 'livro.pdf', caracteres: 10 })
    const user = userEvent.setup()
    const router = abrir()
    await preencher_e_criar(user)
    await waitFor(() => expect(router.state.location.pathname).toBe('/projetos/p9/plano'))

    expect(api.extrair_fatos).toHaveBeenCalledWith('p9')
    expect(api.gerar_enredo).not.toHaveBeenCalled()
    expect(api.enviar_documento.mock.invocationCallOrder[0]).toBeLessThan(api.extrair_fatos.mock.invocationCallOrder[0])
  })

  it('Padrão conforme o elenco: com semente "Uma voz por personagem"; sem semente "Um narrador"', async () => {
    const user = userEvent.setup()
    abrir()
    await user.click(await screen.findByTestId('btn-continuar'))
    await user.click(await screen.findByTestId('btn-continuar'))
    expect(await screen.findByTestId('campo-vozes')).toHaveTextContent('Uma voz por personagem')

    await user.click(screen.getByTestId('btn-passo-anterior'))
    await user.click(screen.getByTestId('remover-sementes'))
    await user.click(screen.getByTestId('btn-continuar'))
    await waitFor(() => expect(screen.getByTestId('campo-vozes')).toHaveTextContent('Um narrador'))
  })

  it('Escolha do usuário prevalece: com semente, "Um narrador" vai como modo_voz narrado', async () => {
    const user = userEvent.setup()
    abrir()
    await user.click(await screen.findByTestId('btn-continuar'))
    await user.click(await screen.findByTestId('btn-continuar'))
    await user.click(await screen.findByTestId('escolher-narrador'))
    await user.click(screen.getByTestId('btn-criar'))
    await waitFor(() => expect(api.criar_projeto).toHaveBeenCalled())
    expect(api.criar_projeto.mock.calls[0][0]).toMatchObject({ modo_voz: 'narrado' })
  })

  it('Documento recusado: mostra erro e sugestão e não gera enredo', async () => {
    extra.ideia = { documento: new File(['x'], 'vazio.txt') }
    api.enviar_documento.mockRejectedValue(
      Object.assign(new Error('Documento sem texto.'), { status: 422, sugestao: 'Envie um arquivo com texto.' }),
    )
    const user = userEvent.setup()
    const router = abrir()
    await preencher_e_criar(user)
    const alerta = await screen.findByTestId('alerta-erro')
    expect(alerta).toHaveTextContent('Documento sem texto.')
    expect(alerta).toHaveTextContent('Envie um arquivo com texto.')
    expect(api.criar_personagem).not.toHaveBeenCalled()
    expect(api.gerar_enredo).not.toHaveBeenCalled()
    expect(router.state.location.pathname).toBe('/canais/c1/series/nova')
  })
})

// ---------------------------------------------------------------- passo Ideia

const { PassoIdeia } = await vi.importActual<typeof import('@/componentes/serie/nova/passo_ideia')>(
  '@/componentes/serie/nova/passo_ideia',
)
const { PassoTecnica } = await vi.importActual<typeof import('@/componentes/serie/nova/passo_tecnica')>(
  '@/componentes/serie/nova/passo_tecnica',
)

const IDEIA_BASE: Ideia = {
  titulo: '', lore: '', sementes: [], documento: null, pagina_inicio: '', pagina_fim: '',
  modo_documento: 'resumo', nivel_resumo: 'equilibrado',
}

// Faz o papel do pai: guarda o valor e repassa ao passo; registra as mudanças e a validade.
function renderizar_ideia(inicial: Partial<Ideia> = {}, minutos?: number) {
  const mudancas: Ideia[] = []
  const validos: boolean[] = []
  function Pai() {
    const [valor, set_valor] = useState<Ideia>({ ...IDEIA_BASE, ...inicial })
    return (
      <PassoIdeia
        valor={valor}
        minutos={minutos}
        on_change={(v) => { mudancas.push(v); set_valor(v) }}
        on_valido={(v) => validos.push(v)}
      />
    )
  }
  render(<Pai />)
  return { mudancas, validos }
}
const ultimo = <T,>(l: T[]): T | undefined => l[l.length - 1]

describe('passo_ideia', () => {
  it('valido é false com título de 1 caractere e true com 2', async () => {
    const user = userEvent.setup()
    const { validos } = renderizar_ideia({ titulo: 'A' })
    expect(ultimo(validos)).toBe(false)
    await user.type(screen.getByLabelText(/^Título/), 'b')
    expect(ultimo(validos)).toBe(true)
  })

  it('espaços nas pontas não contam para o título', () => {
    expect(ultimo(renderizar_ideia({ titulo: ' A ' }).validos)).toBe(false)
  })

  it('a lore é um textarea com contador', () => {
    renderizar_ideia({ lore: 'Era uma vez' })
    const campo = screen.getByTestId('campo-lore')
    expect(campo.querySelector('textarea')).not.toBeNull()
    expect(campo).toHaveTextContent('11 / 2000')
    sem_vazamento()
  })

  it('título vazio sem interação não mostra erro (só depois de sair do campo)', async () => {
    const user = userEvent.setup()
    renderizar_ideia({ titulo: '' })
    expect(document.body.textContent).not.toContain('pelo menos 2 caracteres')
    await user.click(screen.getByLabelText(/^Título/))
    await user.tab()
    expect(document.body.textContent).toContain('pelo menos 2 caracteres')
  })

  it('mostra erro inline quando o título é curto', () => {
    renderizar_ideia({ titulo: 'A' })
    expect(document.body.textContent).toContain('pelo menos 2 caracteres')
  })

  it('adicionar "Ana" duas vezes deixa uma só semente', async () => {
    const user = userEvent.setup()
    const { mudancas } = renderizar_ideia()
    const campo = screen.getByLabelText(/Personagens/)
    await user.type(campo, 'Ana{Enter}')
    await user.type(campo, ' ana {Enter}')
    await user.type(campo, 'Ana{Enter}')
    expect(ultimo(mudancas)?.sementes).toEqual(['Ana'])
    expect(screen.getAllByTestId('semente')).toHaveLength(1)
  })

  it('remover a semente pelo chip', async () => {
    const user = userEvent.setup()
    const { mudancas } = renderizar_ideia({ sementes: ['Ana', 'Beto'] })
    await user.click(screen.getByRole('button', { name: 'Remover Ana' }))
    expect(ultimo(mudancas)?.sementes).toEqual(['Beto'])
  })

  describe('documento por páginas', () => {
    const rotulos = Array.from({ length: 60 }, (_, i) => String(i + 1))
    const analise = {
      nome: 'livro.pdf',
      paginas: 60,
      numeracao: 'rotulos' as const,
      rotulos,
      inicios: rotulos.map((r) => `Começo da página ${r}`),
      tamanhos: rotulos.map((_, i) => 1000 + i),
    }
    const pdf = () => new File(['%PDF'], 'livro.pdf', { type: 'application/pdf' })
    const ROTULO_DOC = 'Documento com a história (opcional)'

    beforeEach(() => {
      api.analisar_documento.mockResolvedValue(analise)
    })

    it('o campo de arquivo aceita só .txt, .md e .pdf', () => {
      renderizar_ideia()
      expect(screen.getByLabelText(ROTULO_DOC)).toHaveAttribute('accept', '.txt,.md,.pdf')
    })

    it('Modo do documento: Resumo fiel marcado com nível; Integral esconde o nível', async () => {
      const user = userEvent.setup()
      const { mudancas } = renderizar_ideia({ documento: new File(['# x'], 'h.md') })
      const modo = await screen.findByTestId('seletor-modo-documento')
      expect(modo).toHaveTextContent('Integral')
      expect(modo).toHaveTextContent('Resumo fiel')
      expect(modo).toHaveTextContent('Inspiração')
      expect(screen.getByRole('radio', { name: /Resumo fiel/ })).toBeChecked()
      const nivel = screen.getByTestId('seletor-nivel-resumo')
      expect(nivel).toHaveTextContent('Essencial')
      expect(nivel).toHaveTextContent('Detalhado')
      expect(screen.getByRole('radio', { name: 'Equilibrado' })).toBeChecked()

      await user.click(screen.getByRole('radio', { name: /Integral/ }))
      expect(ultimo(mudancas)?.modo_documento).toBe('integral')
      expect(screen.queryByTestId('seletor-nivel-resumo')).not.toBeInTheDocument()
    })

    it('Sem documento não há seletor de modo', () => {
      renderizar_ideia()
      expect(screen.queryByTestId('seletor-modo-documento')).not.toBeInTheDocument()
    })

    it('Campos só com PDF: enviar um PDF analisa e mostra páginas e total', async () => {
      const user = userEvent.setup()
      renderizar_ideia()
      await user.upload(screen.getByLabelText(ROTULO_DOC), new File(['# x'], 'h.md', { type: 'text/markdown' }))
      expect(await screen.findByTestId('seletor-modo-documento')).toBeInTheDocument()
      expect(screen.queryByTestId('campo-pagina-inicio')).not.toBeInTheDocument()
      expect(screen.queryByTestId('previa-total')).not.toBeInTheDocument()
      expect(api.analisar_documento).not.toHaveBeenCalled()

      const arquivo = pdf()
      await user.upload(screen.getByLabelText(ROTULO_DOC), arquivo)
      expect(await screen.findByTestId('previa-total')).toHaveTextContent('60 páginas · numeração do PDF')
      expect(api.analisar_documento).toHaveBeenCalledWith(arquivo)
      expect(screen.getByTestId('campo-pagina-inicio')).toBeInTheDocument()
      expect(screen.getByTestId('campo-pagina-fim')).toBeInTheDocument()
    })

    it('Prévia do intervalo', async () => {
      const user = userEvent.setup()
      renderizar_ideia({ documento: pdf() }, 5)
      await screen.findByTestId('previa-total')
      await user.type(screen.getByLabelText('Da página'), '5')
      await user.type(screen.getByLabelText('Até a página'), '8')
      const soma = analise.tamanhos.slice(4, 8).reduce((a, b) => a + b, 0) + 2 * 3
      const previa = await screen.findByTestId('previa-intervalo')
      expect(previa).toHaveTextContent('Começo da página 5')
      expect(previa).toHaveTextContent('Começo da página 8')
      expect(previa).toHaveTextContent(String(soma))
      expect(previa).toHaveTextContent(`${Math.ceil(soma / (5 * 600))} episódio`)
      expect(document.body.textContent).toContain('Numeração do PDF')
    })

    it('Intervalo inválido no wizard', async () => {
      const user = userEvent.setup()
      const { validos } = renderizar_ideia({ titulo: 'Lenda', documento: pdf() })
      await screen.findByTestId('previa-total')
      await user.type(screen.getByLabelText('Da página'), '10')
      await user.type(screen.getByLabelText('Até a página'), '3')
      expect(screen.getByTestId('campo-pagina-fim').textContent).toMatch(/depois|antes|existe/)
      expect(screen.queryByTestId('previa-intervalo')).not.toBeInTheDocument()
      expect(ultimo(validos)).toBe(false)

      await user.clear(screen.getByLabelText('Até a página'))
      await user.type(screen.getByLabelText('Até a página'), '99')
      expect(screen.getByTestId('campo-pagina-fim')).toHaveTextContent('não existe')
      expect(ultimo(validos)).toBe(false)

      await user.clear(screen.getByLabelText('Até a página'))
      await user.type(screen.getByLabelText('Até a página'), '12')
      expect(ultimo(validos)).toBe(true)
    })

    it('falha na análise do PDF mostra o erro', async () => {
      api.analisar_documento.mockRejectedValue(new Error('PDF ilegível.'))
      renderizar_ideia({ documento: pdf() })
      expect(await screen.findByText('PDF ilegível.')).toBeInTheDocument()
    })
  })
})

// ---------------------------------------------------------------- passo Formato

const { PassoFormato } = await vi.importActual<typeof import('@/componentes/serie/nova/passo_formato')>(
  '@/componentes/serie/nova/passo_formato',
)

function formato_teste(id: string, nome: string, falas: 'dialogo' | 'so_narrador', tipo: string, ppm: number, duracao_min: number, origem = 'pronto') {
  const dados = structuredClone(FORMATO_FICCAO.dados)
  dados.falas = falas
  dados.corpo.tipo = tipo as typeof dados.corpo.tipo
  dados.forma.ppm = ppm
  dados.forma.duracao_min = duracao_min
  return { id, nome, descricao: '', origem, referencias_ids: [], dados, origem_campos: {}, criado_em: 1, atualizado_em: 1 }
}
const FORMATOS = [
  formato_teste('pronto:ficcao', 'Ficção com personagens', 'dialogo', 'livre', 150, 5),
  formato_teste('pronto:documental', 'Documental narrado', 'so_narrador', 'cronologia', 140, 8),
  formato_teste('f9', 'Meu formato', 'so_narrador', 'lista', 130, 6, 'copia'),
]

function renderizar_formato(escolhido: string | null = null) {
  const escolhas: Array<{ id: string }> = []
  const validos: boolean[] = []
  function Pai() {
    const [id, set_id] = useState<string | null>(escolhido)
    return (
      <MemoryRouter>
        <PassoFormato
          valor={id}
          on_change={(f) => { escolhas.push(f); set_id(f.id) }}
          on_valido={(v) => validos.push(v)}
        />
      </MemoryRouter>
    )
  }
  render(<Pai />)
  return { escolhas, validos }
}

describe('passo_formato', () => {
  beforeEach(() => {
    api.listar_formatos.mockResolvedValue(FORMATOS)
  })

  it('mostra um card por formato (pronto e da biblioteca) com falas, corpo, ppm e duração, e o link Gerenciar formatos', async () => {
    renderizar_formato()
    const card = await screen.findByTestId('card-formato-pronto:documental')
    expect(card).toHaveTextContent('Documental narrado')
    expect(card).toHaveTextContent('só narrador')
    expect(card).toHaveTextContent('cronologia')
    expect(card).toHaveTextContent('140 ppm')
    expect(card).toHaveTextContent('8 min')
    expect(screen.getByTestId('card-formato-f9')).toHaveTextContent('Meu formato')
    expect(screen.getByRole('link', { name: 'Gerenciar formatos' })).toHaveAttribute('href', '/formatos')
    sem_vazamento()
  })

  it('não vem escolhido: inválido até clicar num card; o clique entrega o formato inteiro e valida', async () => {
    const user = userEvent.setup()
    const { escolhas, validos } = renderizar_formato()
    await user.click(await screen.findByTestId('card-formato-pronto:documental'))
    expect(ultimo(escolhas)?.id).toBe('pronto:documental')
    expect(validos[0]).toBe(false)
    expect(ultimo(validos)).toBe(true)
    expect(screen.getByTestId('card-formato-pronto:documental')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('card-formato-f9')).toHaveAttribute('aria-pressed', 'false')
  })

  it('falha ao listar mostra o erro e deixa o passo inválido', async () => {
    api.listar_formatos.mockRejectedValue(new Error('Sem rede.'))
    const { validos } = renderizar_formato()
    expect(await screen.findByText('Sem rede.')).toBeInTheDocument()
    expect(ultimo(validos)).toBe(false)
  })
})

// ---------------------------------------------------------------- passo Técnica

const TECNICA_BASE: Tecnica = {
  resolucao: '720p', modo_video: 'ken_burns', modelo_movimento: 'wan', visual: 'desenho_2d',
}

const VISUAIS = [
  { id: 'desenho_2d', nome: 'Desenho animado 2D' },
  { id: 'animacao_3d', nome: 'Animação 3D' },
  { id: 'realista', nome: 'Realista' },
  { id: 'livro_ilustrado', nome: 'Livro ilustrado' },
].map((v) => ({
  ...v, descricao: `Descrição ${v.nome}`, kits: ['imagem'], estilo_prompt: 'x', modo_video: 'ken_burns',
  modelo_movimento: null, kits_faltando: [], tamanho_faltando: 0,
}))

function renderizar_tecnica(inicial: Partial<Tecnica> = {}) {
  const mudancas: Tecnica[] = []
  const validos: boolean[] = []
  const vozes: string[] = []
  function Pai() {
    const [valor, set_valor] = useState<Tecnica>({ ...TECNICA_BASE, ...inicial })
    return (
      <PassoTecnica
        valor={valor}
        modo_voz="narrado"
        on_change={(v) => { mudancas.push(v); set_valor(v) }}
        on_modo_voz={(v) => vozes.push(v)}
        on_valido={(v) => validos.push(v)}
      />
    )
  }
  render(<Pai />)
  return { mudancas, validos, vozes }
}

async function abrir_avancado(user: Usuario) {
  await user.click(await screen.findByRole('button', { name: 'Avançado' }))
}
async function escolher(user: Usuario, campo: string | RegExp, opcao: string | RegExp) {
  await user.click(screen.getByRole('combobox', { name: campo }))
  await user.click(await screen.findByRole('option', { name: opcao }))
}

describe('passo_tecnica', () => {
  beforeEach(() => {
    api.listar_visuais.mockResolvedValue(VISUAIS)
  })

  it('sem seletor de modelo e sem pedir a lista de modelos; valido sem outros campos; sem minutos por episódio', async () => {
    const { validos } = renderizar_tecnica()
    expect(await screen.findByRole('combobox', { name: 'Resolução' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: /Modelo/ })).not.toBeInTheDocument()
    expect(screen.queryByTestId('modelos-erro')).not.toBeInTheDocument()
    expect(screen.queryByTestId('sem-modelos')).not.toBeInTheDocument()
    expect(api.listar_modelos_ollama).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('Minutos por episódio')).not.toBeInTheDocument()
    await waitFor(() => expect(ultimo(validos)).toBe(true))
    sem_vazamento()
  })

  it('a resolução padrão é 720p', async () => {
    const user = userEvent.setup()
    const { mudancas } = renderizar_tecnica({ resolucao: '' as unknown as '720p' })
    await screen.findByRole('combobox', { name: 'Resolução' })
    expect(ultimo(mudancas)?.resolucao).toBe('720p')
    await user.click(screen.getByRole('combobox', { name: 'Resolução' }))
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual(['720p', '1080p'])
  })

  it('sem seletor de estilo (LoRA) nem de checkpoint, mesmo com "Avançado" aberto', async () => {
    const user = userEvent.setup()
    renderizar_tecnica()
    await abrir_avancado(user)
    expect(await screen.findByRole('combobox', { name: 'Modo de vídeo' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Estilo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Checkpoint' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Sem estilo/)).not.toBeInTheDocument()
    expect(document.body.textContent).not.toContain('Sistema › Modelos')
  })

  it('no visual personalizado explica que a imagem usa o FLUX.2 klein sem texto de estilo', async () => {
    renderizar_tecnica({ visual: 'personalizado' })
    expect(await screen.findByTestId('aviso-personalizado')).toHaveTextContent(
      'a imagem usa o FLUX.2 klein sem texto de estilo',
    )
  })

  it('com um visual pronto não mostra a explicação do personalizado', async () => {
    renderizar_tecnica({ visual: 'realista' })
    expect(await screen.findByTestId('card-visual-realista')).toBeInTheDocument()
    expect(screen.queryByTestId('aviso-personalizado')).not.toBeInTheDocument()
  })

  it('o modo de vídeo tem só Ken Burns e Wan 2.2 14B (sem LTX), com Ken Burns por padrão', async () => {
    const user = userEvent.setup()
    renderizar_tecnica()
    await abrir_avancado(user)
    const campo = await screen.findByRole('combobox', { name: 'Modo de vídeo' })
    expect(campo).toHaveTextContent('Ken Burns')
    await user.click(campo)
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
      'Ken Burns', 'Wan 2.2 14B',
    ])
  })

  it('escolher Wan 2.2 14B emite modo_video movimento e modelo_movimento wan', async () => {
    const user = userEvent.setup()
    const { mudancas } = renderizar_tecnica()
    await abrir_avancado(user)
    await escolher(user, 'Modo de vídeo', 'Wan 2.2 14B')
    expect(ultimo(mudancas)).toMatchObject({ modo_video: 'movimento', modelo_movimento: 'wan' })
  })

  it('escolher Wan e depois Ken Burns volta a ken_burns', async () => {
    const user = userEvent.setup()
    const { mudancas } = renderizar_tecnica()
    await abrir_avancado(user)
    await escolher(user, 'Modo de vídeo', 'Wan 2.2 14B')
    await escolher(user, 'Modo de vídeo', 'Ken Burns')
    expect(ultimo(mudancas)?.modo_video).toBe('ken_burns')
  })

  it('os cards de visual aparecem à vista e o modo de vídeo só ao abrir "Avançado"', async () => {
    const user = userEvent.setup()
    renderizar_tecnica()
    expect(await screen.findByTestId('card-visual-animacao_3d')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Modo de vídeo' })).not.toBeInTheDocument()
    await abrir_avancado(user)
    expect(await screen.findByRole('combobox', { name: 'Modo de vídeo' })).toBeInTheDocument()
  })

  it('escolher "Animação 3D" emite visual animacao_3d', async () => {
    const user = userEvent.setup()
    const { mudancas } = renderizar_tecnica()
    await user.click(await screen.findByTestId('card-visual-animacao_3d'))
    expect(ultimo(mudancas)?.visual).toBe('animacao_3d')
  })

  it('mudar o modo de vídeo em "Avançado" grava visual personalizado', async () => {
    const user = userEvent.setup()
    const { mudancas } = renderizar_tecnica()
    await abrir_avancado(user)
    await escolher(user, 'Modo de vídeo', 'Wan 2.2 14B')
    expect(ultimo(mudancas)).toMatchObject({ visual: 'personalizado', modelo_movimento: 'wan' })
  })

  it('Vozes: escolher "Uma voz por personagem" avisa o pai', async () => {
    const user = userEvent.setup()
    const { vozes } = renderizar_tecnica()
    await screen.findByRole('combobox', { name: 'Vozes' })
    await escolher(user, 'Vozes', 'Uma voz por personagem')
    expect(ultimo(vozes)).toBe('personagens')
  })
})

// ---------------------------------------------------------------- cards de visual

const GB = 1024 ** 3
type KitFaltando = { id: string; nome: string; tamanho_bytes: number }

function visual(id: string, nome: string, kits_faltando: KitFaltando[] = []) {
  return {
    id, nome, descricao: `Descrição ${nome}`, kits: ['imagem'], estilo_prompt: 'x', modo_video: 'ken_burns',
    modelo_movimento: null, kits_faltando, tamanho_faltando: kits_faltando.reduce((s, f) => s + f.tamanho_bytes, 0),
  }
}
const VIDEO_IA: KitFaltando = { id: 'video_ia', nome: 'Vídeo com IA', tamanho_bytes: 29 * GB }
const lista_visuais = (com_falta = true) => [
  visual('desenho_2d', 'Desenho animado 2D'),
  {
    ...visual('animacao_3d', 'Animação 3D', com_falta ? [VIDEO_IA] : []),
    kits: ['imagem', 'video_ia'], modo_video: 'movimento', modelo_movimento: 'wan',
  },
  visual('realista', 'Realista'),
  visual('livro_ilustrado', 'Livro ilustrado'),
]
// Kit `video_ia` com dois arquivos faltando (20 GB + 9 GB) e um já instalado (que não emite progresso).
const KIT_VIDEO_IA = {
  id: 'video_ia', nome: 'Vídeo com IA', descricao: 'Wan 2.2', nos: [], tamanho_total: 31 * GB, faltam_bytes: 29 * GB,
  visuais: ['animacao_3d', 'realista'], estado: 'parcial',
  arquivos: [
    { id: 'wan_alto', nome: 'Wan alto', tamanho_bytes: 20 * GB, estado: 'ausente' },
    { id: 'wan_baixo', nome: 'Wan baixo', tamanho_bytes: 9 * GB, estado: 'ausente' },
    { id: 'umt5', nome: 'UMT5', tamanho_bytes: 2 * GB, estado: 'instalado' },
  ],
}

async function montar_cards(valor: string | null) {
  api.listar_visuais.mockResolvedValue(lista_visuais())
  const on_escolher = vi.fn()
  render(<CardsVisual valor={valor} on_escolher={on_escolher} />)
  await screen.findByTestId('card-visual-animacao_3d')
  return { on_escolher }
}

function progresso(p: Record<string, { fase: 'baixando' | 'concluido' | 'erro'; bytes?: number; total?: number; erro?: string }>) {
  act(() => {
    useFilaStore.setState({
      progresso_modelos: Object.fromEntries(Object.entries(p).map(([id, x]) => [id, { id, ...x }])),
    })
  })
}

describe('cards_visual', () => {
  beforeEach(() => {
    useFilaStore.setState({ progresso_modelos: {} })
    api.instalar_kit.mockResolvedValue({ id: 'video_ia', estado: 'baixando' })
    api.listar_kits.mockResolvedValue([KIT_VIDEO_IA])
  })

  it('mostra os quatro cards com nome e descrição', async () => {
    await montar_cards('desenho_2d')
    for (const id of ['desenho_2d', 'animacao_3d', 'realista', 'livro_ilustrado']) {
      expect(screen.getByTestId(`card-visual-${id}`)).toBeInTheDocument()
    }
    expect(document.body.textContent).toContain('Animação 3D')
    expect(document.body.textContent).toContain('Descrição Realista')
    sem_vazamento()
  })

  it('destaca só o escolhido', async () => {
    await montar_cards('animacao_3d')
    expect(screen.getByTestId('card-visual-animacao_3d')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('card-visual-desenho_2d')).toHaveAttribute('aria-pressed', 'false')
  })

  it('personalizado não destaca nenhum e mostra o aviso', async () => {
    await montar_cards('personalizado')
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0)
    expect(document.body.textContent).toContain('Visual personalizado (ajustado em Avançado)')
  })

  it('clicar chama on_escolher com o id', async () => {
    const user = userEvent.setup()
    const { on_escolher } = await montar_cards(null)
    await user.click(screen.getByTestId('card-visual-livro_ilustrado'))
    expect(on_escolher).toHaveBeenCalledWith('livro_ilustrado')
  })

  it('Animação 3D sem o kit video_ia mostra a falta e baixa o kit pelo botão (sem escolher o card)', async () => {
    const user = userEvent.setup()
    const { on_escolher } = await montar_cards('desenho_2d')
    const card = screen.getByTestId('card-visual-animacao_3d')
    expect(card).toHaveTextContent('Precisa baixar 29,0 GB')
    expect(card).toHaveTextContent('Vídeo com IA')
    await user.click(screen.getByRole('button', { name: 'Baixar agora' }))
    expect(api.instalar_kit).toHaveBeenCalledWith('video_ia')
    // O download segue em segundo plano: a lista só recarrega quando o SSE avisa o fim.
    expect(api.listar_visuais).toHaveBeenCalledTimes(1)
    expect(on_escolher).not.toHaveBeenCalled()
  })

  it('Baixar agora pelo card: mostra o progresso do kit e some a falta ao terminar', async () => {
    const user = userEvent.setup()
    await montar_cards('animacao_3d')
    await user.click(within_card('animacao_3d', 'Baixar agora'))
    await waitFor(() => expect(api.listar_kits).toHaveBeenCalled())
    // 20 GB do primeiro arquivo baixados de 29 GB que faltam no kit → 69%.
    progresso({ wan_alto: { fase: 'concluido', bytes: 20 * GB, total: 20 * GB }, wan_baixo: { fase: 'baixando', bytes: 0, total: 9 * GB } })
    await waitFor(() => expect(screen.getByTestId('card-visual-animacao_3d')).toHaveTextContent('Baixando 69%'))
    expect(api.listar_visuais).toHaveBeenCalledTimes(1)
    api.listar_visuais.mockResolvedValue(lista_visuais(false))
    progresso({ wan_alto: { fase: 'concluido', bytes: 20 * GB, total: 20 * GB }, wan_baixo: { fase: 'concluido', bytes: 9 * GB, total: 9 * GB } })
    await waitFor(() => expect(api.listar_visuais).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByTestId('card-visual-animacao_3d')).not.toHaveTextContent('Precisa baixar'))
    expect(screen.queryByTestId('progresso-visual-animacao_3d')).not.toBeInTheDocument()
  })

  it('kit com nó só termina com o concluido do id do kit', async () => {
    api.listar_kits.mockResolvedValue([{ ...KIT_VIDEO_IA, nos: [{ nome: 'VHS', estado: 'ausente' }] }])
    const user = userEvent.setup()
    await montar_cards('animacao_3d')
    await user.click(within_card('animacao_3d', 'Baixar agora'))
    await waitFor(() => expect(api.listar_kits).toHaveBeenCalled())
    const arquivos = { wan_alto: { fase: 'concluido' as const, total: 20 * GB }, wan_baixo: { fase: 'concluido' as const, total: 9 * GB } }
    progresso(arquivos)
    await waitFor(() => expect(screen.getByTestId('card-visual-animacao_3d')).toHaveTextContent('Baixando 100%'))
    expect(api.listar_visuais).toHaveBeenCalledTimes(1)
    progresso({ ...arquivos, video_ia: { fase: 'concluido' } })
    await waitFor(() => expect(api.listar_visuais).toHaveBeenCalledTimes(2))
  })

  it('falha no pedido mostra o erro no card', async () => {
    api.instalar_kit.mockRejectedValue(new Error('Sem espaço em disco.'))
    const user = userEvent.setup()
    await montar_cards('animacao_3d')
    await user.click(within_card('animacao_3d', 'Baixar agora'))
    expect(await screen.findByText('Sem espaço em disco.')).toBeInTheDocument()
  })

  it('falha no download (SSE) mostra o erro no card', async () => {
    const user = userEvent.setup()
    await montar_cards('animacao_3d')
    await user.click(within_card('animacao_3d', 'Baixar agora'))
    await waitFor(() => expect(api.listar_kits).toHaveBeenCalled())
    progresso({ wan_alto: { fase: 'erro', erro: 'Conexão caiu.' } })
    expect(await screen.findByText('Conexão caiu.')).toBeInTheDocument()
  })
})

function within_card(id: string, botao: string): HTMLElement {
  const card = screen.getByTestId(`card-visual-${id}`)
  const b = Array.from(card.querySelectorAll('button')).find((x) => x.textContent?.includes(botao))
  if (!b) throw new Error(`Botão "${botao}" não encontrado no card ${id}`)
  return b
}

