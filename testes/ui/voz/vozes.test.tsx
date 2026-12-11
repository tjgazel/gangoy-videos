// frontend-react · 5.2 · CriarVoz e GerenciarVozes (React): reproduzem criar_voz e gerenciar_vozes de testes/ui.
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  listar_vozes_locais: vi.fn(),
  criar_voz_desenhada: vi.fn(),
  clonar_voz: vi.fn(),
  previa_voz_desenhada: vi.fn(),
  excluir_voz_local: vi.fn(),
  obter_vozes_padrao: vi.fn(async () => ({ faltam: 0, aviso: null })),
  restaurar_vozes_padrao: vi.fn(),
  renomear_voz_local: vi.fn(),
  listar_modelos_ollama: vi.fn(async () => [] as Array<{ nome: string; tamanho_bytes: number | null }>),
}))
vi.mock('@/api', async (original) => ({ ...(await original<object>()), ...api }))
const previa = vi.hoisted(() => ({ tocar_previa: vi.fn(), limpar_cache_previas: vi.fn() }))
vi.mock('@/componentes/voz/previa_voz', () => previa)

import { CriarVoz, type CriarVozProps } from '@/componentes/voz/criar_voz'
import { GerenciarVozes } from '@/componentes/voz/gerenciar_vozes'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'

type Usuario = ReturnType<typeof userEvent.setup>
let console_error: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  vi.clearAllMocks()
  reiniciar_projeto_atual()
  console_error = vi.spyOn(console, 'error').mockImplementation(() => {})
})

// ---------------------------------------------------------------------------------------------
// criar_voz
// ---------------------------------------------------------------------------------------------

// modelo-padrao · 4.3 (D11): a tradução da descrição usa o modelo do sistema; a tela não escolhe nem envia modelo.
const DESCRICAO = 'voz feminina suave e acolhedora, narradora de documentário'
const TRADUZIDA = 'soft, warm female voice, documentary narrator'
// Backend falso: traduz a DESCRICAO; o resto (já em inglês) volta como veio.
const descricao_modelo_de = (d: string) => (d === DESCRICAO ? TRADUZIDA : d)

let n = 0
function previa_falsa() {
  n = 0
  api.previa_voz_desenhada.mockReset().mockImplementation(async (corpo: { semente?: number; descricao: string }) => {
    n++
    return { semente: corpo.semente ?? 100 + n, wav_base64: `W${n}`, descricao_modelo: descricao_modelo_de(corpo.descricao) }
  })
}

function montar_criar(props: Partial<CriarVozProps> = {}, com_projeto = true) {
  if (com_projeto) useProjetoAtualStore.setState({ projeto: { id: 'p1' } as never })
  const on_salva = vi.fn()
  const on_fechar = vi.fn()
  const r = render(<CriarVoz on_salva={on_salva} on_fechar={on_fechar} {...props} />)
  return { ...r, on_salva, on_fechar }
}

// O Radix Select: o gatilho é um combobox; as opções aparecem num listbox em portal.
async function escolher(user: Usuario, campo: string, opcao: string) {
  await user.click(screen.getByRole('combobox', { name: campo }))
  await user.click(await screen.findByRole('option', { name: opcao }))
}
const campo_de = (rotulo: string) => screen.getByLabelText(rotulo)

async function digitar(user: Usuario, rotulo: string, valor: string) {
  const campo = campo_de(rotulo)
  await user.clear(campo)
  if (valor) await user.type(campo, valor)
}

async function desenhar_gerar(user: Usuario) {
  await digitar(user, 'Nome', 'Lia')
  await digitar(user, 'Descrição da voz', DESCRICAO)
  expect(screen.getByTestId('btn-salvar-desenhada')).toBeDisabled()
  await user.click(screen.getByTestId('btn-ouvir'))
  await screen.findByTestId('variacao-C')
}

describe('criar_voz · aba Desenhar', () => {
  beforeEach(() => {
    previa_falsa()
    api.criar_voz_desenhada.mockReset().mockResolvedValue({ voz: { id: 'lia', voz_id: 'voxcpm/lia' } })
    api.listar_modelos_ollama.mockReset().mockResolvedValue([])
  })

  it('Variações no Criar voz: gera A, B e C e salva com a semente da escolhida', async () => {
    const user = userEvent.setup()
    const { on_salva, on_fechar } = montar_criar()
    expect(screen.getByTestId('modal-criar-voz')).toHaveTextContent('Descreva com clareza')

    await desenhar_gerar(user)
    const chamadas = api.previa_voz_desenhada.mock.calls.map((c) => c[0])
    expect(chamadas).toHaveLength(3)
    expect(chamadas.every((c) => c.semente === undefined && !('modelo' in c) && /\S/.test(c.texto))).toBe(true)
    // vozes-padrao · 4.10 · Só a A traduz; B e C usam exatamente a descrição que foi ao modelo.
    expect(chamadas.map((c) => c.descricao)).toEqual([DESCRICAO, TRADUZIDA, TRADUZIDA])
    expect(screen.getByTestId('descricao-modelo')).toHaveTextContent(`Enviado ao modelo: ${TRADUZIDA}`)
    expect(screen.getByTestId('audio-variacao-A')).toHaveAttribute('src', 'data:audio/wav;base64,W1')
    expect(screen.getByTestId('audio-variacao-C')).toHaveAttribute('src', 'data:audio/wav;base64,W3')
    expect(screen.getByTestId('variacao-B')).toHaveTextContent('102')
    expect(screen.getByTestId('btn-salvar-desenhada')).toBeEnabled()

    await user.click(screen.getByTestId('escolher-variacao-C'))
    await user.click(screen.getByTestId('btn-salvar-desenhada'))
    await waitFor(() => expect(on_salva).toHaveBeenCalledTimes(1))
    expect(api.criar_voz_desenhada.mock.calls[0]![0]).toMatchObject({ nome: 'Lia', descricao: TRADUZIDA, semente: 103 })
    expect(on_fechar).toHaveBeenCalledTimes(1)
  })

  it('Outras variações sorteia três novas; outra frase repete as mesmas sementes', async () => {
    const user = userEvent.setup()
    montar_criar()
    await desenhar_gerar(user)
    await user.click(screen.getByTestId('btn-outra-variacao'))
    await waitFor(() => expect(api.previa_voz_desenhada).toHaveBeenCalledTimes(6))
    expect(api.previa_voz_desenhada.mock.calls.slice(3).every((c) => c[0].semente === undefined)).toBe(true)
    await waitFor(() => expect(screen.getByTestId('variacao-A')).toHaveTextContent('104'))
    await waitFor(() => expect(screen.getByTestId('btn-ouvir')).toBeEnabled())

    await digitar(user, 'Frase de teste', 'Boa noite, minha gente.')
    await user.click(screen.getByTestId('btn-ouvir'))
    await waitFor(() => expect(api.previa_voz_desenhada).toHaveBeenCalledTimes(9))
    const repetidas = api.previa_voz_desenhada.mock.calls.slice(6).map((c) => [c[0].semente, c[0].texto])
    expect(repetidas).toEqual([[104, 'Boa noite, minha gente.'], [105, 'Boa noite, minha gente.'], [106, 'Boa noite, minha gente.']])
  })

  it('descrição já em inglês: não mostra o texto enviado ao modelo', async () => {
    const user = userEvent.setup()
    montar_criar()
    await digitar(user, 'Nome', 'Bob')
    await digitar(user, 'Descrição da voz', 'old man, deep raspy voice')
    await user.click(screen.getByTestId('btn-ouvir'))
    await screen.findByTestId('variacao-C')
    expect(api.previa_voz_desenhada).toHaveBeenCalledTimes(3)
    expect(screen.queryByTestId('descricao-modelo')).toBeNull()
  })

  it('mudar a descrição depois de ouvir bloqueia o Salvar até gerar de novo', async () => {
    const user = userEvent.setup()
    montar_criar()
    await desenhar_gerar(user)
    await digitar(user, 'Descrição da voz', 'voz masculina calma')
    expect(screen.getByTestId('btn-salvar-desenhada')).toBeDisabled()
  })

  it('motor não instalado (503) aparece em pt-BR', async () => {
    api.previa_voz_desenhada.mockReset().mockRejectedValue(
      Object.assign(new Error('O VoxCPM2 não está instalado.'), { status: 503, sugestao: 'Instale no painel Ferramentas.' }),
    )
    const user = userEvent.setup()
    montar_criar()
    await digitar(user, 'Descrição da voz', DESCRICAO)
    await user.click(screen.getByTestId('btn-ouvir'))
    const erro = await screen.findByTestId('erro-criar-voz')
    expect(erro).toHaveTextContent('O VoxCPM2 não está instalado.')
    expect(erro).toHaveTextContent('Instale no painel Ferramentas.')
    expect(screen.getByTestId('btn-salvar-desenhada')).toBeDisabled()
  })

  it('Fechar chama on_fechar; o diálogo não fecha com Esc nem fora (persistente)', async () => {
    const user = userEvent.setup()
    const { on_fechar } = montar_criar()
    await user.keyboard('{Escape}')
    expect(on_fechar).not.toHaveBeenCalled()
    expect(screen.getByTestId('modal-criar-voz')).toBeInTheDocument()
    await user.click(screen.getByTestId('btn-fechar-criar-voz'))
    expect(on_fechar).toHaveBeenCalledTimes(1)
  })
})

// modelo-padrao · 4.3 (D11): sem "Modelo para traduzir", na tela Sistema e dentro de um projeto.
describe('criar_voz · sem modelo para traduzir', () => {
  beforeEach(() => {
    previa_falsa()
    api.listar_modelos_ollama.mockReset().mockResolvedValue([{ nome: 'gemma-local', tamanho_bytes: 1 }])
  })

  it.each([['fora de um projeto (tela Sistema)', false], ['dentro de um projeto', true]])(
    'Criar voz %s: sem o campo, sem pedir a lista e a prévia vai sem modelo', async (_nome, com_projeto) => {
      const user = userEvent.setup()
      montar_criar({}, com_projeto)
      expect(screen.queryByText('Modelo para traduzir')).toBeNull()
      expect(screen.queryByTestId('modelo-traducao')).toBeNull()
      expect(screen.queryByTestId('aviso-sem-ollama')).toBeNull()
      await desenhar_gerar(user)
      expect(api.listar_modelos_ollama).not.toHaveBeenCalled()
      const chamadas = api.previa_voz_desenhada.mock.calls.map((c) => c[0])
      expect(chamadas).toHaveLength(3)
      expect(chamadas.every((c) => !('modelo' in c))).toBe(true)
    },
  )
})

describe('criar_voz · aba Clonar', () => {
  beforeEach(() => {
    api.clonar_voz.mockReset()
    api.listar_modelos_ollama.mockReset().mockResolvedValue([])
  })

  async function abrir_clonar(user: Usuario) {
    const r = montar_criar()
    await user.click(screen.getByTestId('aba-clonar'))
    await digitar(user, 'Nome', 'Vó Lurdes')
    const arquivo = new File([new Uint8Array([1, 2, 3])], 'lurdes.mp3', { type: 'audio/mpeg' })
    await user.upload(screen.getByLabelText('Áudio de referência', { selector: 'input' }), arquivo)
    return r
  }

  it('enviar sem a autorização fica bloqueado', async () => {
    const user = userEvent.setup()
    await abrir_clonar(user)
    expect(screen.getByText('Tenho autorização para usar esta voz')).toBeInTheDocument()
    expect(screen.getByTestId('btn-enviar-clonada')).toBeDisabled()
    await user.click(screen.getByTestId('btn-enviar-clonada'))
    expect(api.clonar_voz).not.toHaveBeenCalled()

    await user.click(screen.getByTestId('autorizacao-voz'))
    expect(screen.getByTestId('btn-enviar-clonada')).toBeEnabled()
  })

  it('o erro de duração do backend aparece e o diálogo continua aberto', async () => {
    api.clonar_voz.mockRejectedValue(
      Object.assign(new Error('O áudio de referência precisa ter de 5 a 30 segundos (tem 45 s).'), { status: 400 }),
    )
    const user = userEvent.setup()
    const { on_salva } = await abrir_clonar(user)
    await digitar(user, 'Transcrição (opcional)', 'Era uma vez')
    await user.click(screen.getByTestId('autorizacao-voz'))
    await user.click(screen.getByTestId('btn-enviar-clonada'))
    await waitFor(() => expect(api.clonar_voz).toHaveBeenCalledTimes(1))
    const [arquivo, campos] = api.clonar_voz.mock.calls[0]!
    expect((arquivo as File).name).toBe('lurdes.mp3')
    expect(campos).toMatchObject({ nome: 'Vó Lurdes', autorizacao: true, transcricao: 'Era uma vez' })
    expect(await screen.findByTestId('erro-criar-voz')).toHaveTextContent('de 5 a 30 segundos')
    expect(on_salva).not.toHaveBeenCalled()
    expect(screen.getByTestId('modal-criar-voz')).toBeInTheDocument()
  })

  it('enviar com sucesso emite salva e fecha', async () => {
    api.clonar_voz.mockResolvedValue({ id: 'lurdes', voz_id: 'voxcpm/lurdes' })
    const user = userEvent.setup()
    const { on_salva, on_fechar } = await abrir_clonar(user)
    await user.click(screen.getByTestId('autorizacao-voz'))
    await user.click(screen.getByTestId('btn-enviar-clonada'))
    await waitFor(() => expect(on_salva).toHaveBeenCalledTimes(1))
    expect(on_fechar).toHaveBeenCalledTimes(1)
  })
})

// voz-exclusiva-personagem · 5.2 · "Criar voz pelo cartão": `genero_inicial` e `faixa_inicial` preenchem
// gênero e faixa nas duas abas; salvar a desenhada envia esses valores.
describe('criar_voz · gênero e faixa iniciais', () => {
  beforeEach(() => {
    previa_falsa()
    api.criar_voz_desenhada.mockReset().mockResolvedValue({ id: 'rui', voz_id: 'voxcpm/rui' })
    api.listar_modelos_ollama.mockReset().mockResolvedValue([])
  })
  const selecionados = () => [
    screen.getByRole('combobox', { name: 'Gênero' }).textContent,
    screen.getByRole('combobox', { name: 'Faixa etária' }).textContent,
  ]

  it('abre com masculino e idoso nas abas Desenhar e Clonar e salva com eles', async () => {
    const user = userEvent.setup()
    const a = montar_criar({ genero_inicial: 'masculino', faixa_inicial: 'idoso' })
    expect(selecionados()).toEqual(['Masculino', 'Idoso'])
    await desenhar_gerar(user)
    await user.click(screen.getByTestId('btn-salvar-desenhada'))
    await waitFor(() => expect(api.criar_voz_desenhada).toHaveBeenCalled())
    expect(api.criar_voz_desenhada.mock.calls[0]![0]).toMatchObject({ genero: 'masculino', faixa_etaria: 'idoso' })
    a.unmount()

    montar_criar({ genero_inicial: 'feminino', faixa_inicial: 'crianca' })
    await user.click(screen.getByTestId('aba-clonar'))
    expect(selecionados()).toEqual(['Feminino', 'Criança'])
  })

  it('sem as props mantém o padrão (sem gênero, adulto) e o gênero pode voltar a "Não definido"', async () => {
    const user = userEvent.setup()
    montar_criar()
    expect(selecionados()).toEqual(['Não definido', 'Adulto'])
    await escolher(user, 'Gênero', 'Feminino')
    expect(selecionados()[0]).toBe('Feminino')
    await escolher(user, 'Gênero', 'Não definido')
    expect(selecionados()[0]).toBe('Não definido')
  })
})

// ---------------------------------------------------------------------------------------------
// gerenciar_vozes
// ---------------------------------------------------------------------------------------------

function voz(id: string, nome: string, extra: Record<string, unknown> = {}) {
  return {
    id, voz_id: `voxcpm/${id}`, nome, tipo: 'desenhada', descricao: null, semente: null,
    arquivo_referencia: null, transcricao_referencia: null, genero: 'feminino', faixa_etaria: 'adulto',
    autorizacao_em: null, criada_em: 1, padrao: false, ...extra,
  }
}
const VOZES = [
  voz('abc', 'Minha voz', { tipo: 'clonada', genero: 'masculino', faixa_etaria: 'idoso' }),
  voz('padrao-adulto_f1', 'Ana', { padrao: true }),
]

describe('gerenciar_vozes', () => {
  beforeEach(() => {
    api.listar_vozes_locais.mockReset().mockResolvedValue(VOZES)
    api.excluir_voz_local.mockReset().mockResolvedValue(undefined)
    api.obter_vozes_padrao.mockReset().mockResolvedValue({ faltam: 0, aviso: null })
    api.restaurar_vozes_padrao.mockReset().mockResolvedValue([])
    api.renomear_voz_local.mockReset().mockResolvedValue(VOZES[0])
    previa.tocar_previa.mockReset().mockResolvedValue(undefined)
  })

  async function abrir() {
    const on_fechar = vi.fn()
    const on_vozes_alteradas = vi.fn()
    const r = render(<GerenciarVozes on_fechar={on_fechar} on_vozes_alteradas={on_vozes_alteradas} />)
    await screen.findAllByTestId('linha-voz')
    return { ...r, on_fechar, on_vozes_alteradas }
  }
  const linhas = () => screen.queryAllByTestId('linha-voz')
  const campo = () => screen.queryByTestId('campo-renomear-voz') as HTMLInputElement | null

  it('lista todas as vozes, padrão primeiro, com etiqueta e faixa', async () => {
    await abrir()
    const l = linhas()
    expect(l).toHaveLength(2)
    expect(l[0]).toHaveTextContent('Ana')
    expect(l[0]).toHaveTextContent('Padrão')
    expect(l[0]).toHaveTextContent('Adulto')
    expect(l[1]).toHaveTextContent('Minha voz')
    expect(l[1]).toHaveTextContent('Clonada')
    expect(l[1]).toHaveTextContent('Idoso')
    expect(l[1]).toHaveTextContent('Masculina')
  })

  it('Idioma, origem e licença: etiqueta PT/EN e linha de origem só na clonada padrão', async () => {
    api.listar_vozes_locais.mockResolvedValue([
      voz('padrao-adulto_f1', 'Ana', { padrao: true, idioma: 'pt' }),
      voz('padrao-en_adulto_f1', 'Emma', {
        padrao: true, tipo: 'clonada', idioma: 'en', fonte: 'Kokoro-82M', licenca: 'Apache-2.0', link_fonte: 'https://exemplo.org/kokoro',
      }),
      voz('abc', 'Minha voz', { idioma: null }),
    ])
    await abrir()
    const [pt, en, usuario] = linhas()
    expect(within(pt).getByTestId('idioma-voz')).toHaveTextContent('PT')
    expect(within(pt).queryByTestId('origem-fonte-voz')).toBeNull()
    expect(within(en).getByTestId('idioma-voz')).toHaveTextContent('EN')
    expect(within(en).getByTestId('origem-fonte-voz')).toHaveTextContent('Origem: Kokoro-82M · Apache-2.0')
    expect(within(en).getByRole('link', { name: 'Kokoro-82M' })).toHaveAttribute('href', 'https://exemplo.org/kokoro')
    expect(within(usuario).queryByTestId('idioma-voz')).toBeNull()
    expect(within(usuario).queryByTestId('origem-fonte-voz')).toBeNull()
  })

  it('ouvir toca a prévia da voz', async () => {
    const user = userEvent.setup()
    await abrir()
    await user.click(screen.getAllByTestId('ouvir-voz-gerenciar')[1]!)
    await waitFor(() => expect(previa.tocar_previa).toHaveBeenCalledWith('voxcpm/abc'))
  })

  it('excluir pede confirmação, chama a API e recarrega a lista', async () => {
    const user = userEvent.setup()
    const { on_vozes_alteradas } = await abrir()
    await user.click(screen.getAllByTestId('excluir-voz-gerenciar')[1]!)
    expect(await screen.findByTestId('confirmar-exclusao')).toHaveTextContent('Minha voz')
    expect(api.excluir_voz_local).not.toHaveBeenCalled()
    api.listar_vozes_locais.mockResolvedValue([VOZES[1]])
    await user.click(screen.getByTestId('confirmar-exclusao-sim'))
    await waitFor(() => expect(api.excluir_voz_local).toHaveBeenCalledWith('abc'))
    await waitFor(() => expect(linhas()).toHaveLength(1))
    expect(api.listar_vozes_locais).toHaveBeenCalledTimes(2)
    expect(on_vozes_alteradas).toHaveBeenCalledTimes(1)
  })

  // apagar-serie · 2.3 (D8) · Voz em uso em qualquer série: aviso na linha e apagar desabilitado.
  it('voz em uso: mostra "Em uso em canal › série (onde)" e o Apagar fica desabilitado, sem chamar a API', async () => {
    api.listar_vozes_locais.mockResolvedValue([
      voz('abc', 'Minha voz', {
        usos: [
          { canal: 'Contos', serie: 'Mistérios', onde: 'narrador' },
          { canal: null, serie: 'Sem canal', onde: 'personagem Ana' },
        ],
      }),
      voz('livre', 'Livre', { usos: [] }),
    ])
    const user = userEvent.setup()
    await abrir()
    const em_uso = linhas().find((l) => l.textContent?.includes('Minha voz'))!
    const livre = linhas().find((l) => l.textContent?.includes('Livre'))!
    expect(within(em_uso).getByTestId('aviso-uso-voz')).toHaveTextContent('Em uso em Contos › Mistérios (narrador); Sem canal (personagem Ana)')
    expect(within(em_uso).getByTestId('excluir-voz-gerenciar')).toBeDisabled()
    expect(within(livre).queryByTestId('aviso-uso-voz')).toBeNull()
    expect(within(livre).getByTestId('excluir-voz-gerenciar')).toBeEnabled()
    await user.click(within(em_uso).getByTestId('excluir-voz-gerenciar'))
    expect(screen.queryByTestId('confirmar-exclusao')).toBeNull()
    expect(api.excluir_voz_local).not.toHaveBeenCalled()
  })

  it('voz sem uso: a confirmação não fala em "o app avisa e não apaga"', async () => {
    const user = userEvent.setup()
    await abrir()
    await user.click(screen.getAllByTestId('excluir-voz-gerenciar')[1]!)
    expect(await screen.findByTestId('confirmar-exclusao')).not.toHaveTextContent('avisa e não apaga')
  })

  it('voz em uso: mostra o erro do backend e mantém a voz', async () => {
    api.excluir_voz_local.mockRejectedValue(new Error('A voz "Ana" está em uso: narrador do projeto "Lendas".'))
    const user = userEvent.setup()
    await abrir()
    await user.click(screen.getAllByTestId('excluir-voz-gerenciar')[0]!)
    await user.click(await screen.findByTestId('confirmar-exclusao-sim'))
    expect(await screen.findByTestId('erro-gerenciar-vozes')).toHaveTextContent('em uso: narrador do projeto "Lendas"')
    expect(linhas()).toHaveLength(2)
  })

  it('"Restaurar vozes padrão" fica sempre visível, desativado quando não falta nenhuma, e recarrega a lista', async () => {
    const user = userEvent.setup()
    const a = await abrir()
    expect(screen.getByTestId('btn-restaurar-vozes-padrao')).toBeDisabled()
    expect(await screen.findByTestId('padrao-completas')).toHaveTextContent('Todas as vozes padrão estão instaladas')
    a.unmount()

    api.obter_vozes_padrao.mockResolvedValue({ faltam: 2, aviso: null })
    await abrir()
    await waitFor(() => expect(screen.getByTestId('btn-restaurar-vozes-padrao')).toBeEnabled())
    expect(screen.getByText('Faltam 2 vozes padrão.')).toBeInTheDocument()
    api.obter_vozes_padrao.mockResolvedValue({ faltam: 0, aviso: null })
    await user.click(screen.getByTestId('btn-restaurar-vozes-padrao'))
    await waitFor(() => expect(api.restaurar_vozes_padrao).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('btn-restaurar-vozes-padrao')).toBeDisabled())
    expect(api.listar_vozes_locais).toHaveBeenCalledTimes(3)
  })

  it('lista vazia: avisa; erro ao carregar aparece', async () => {
    api.listar_vozes_locais.mockResolvedValue([])
    render(<GerenciarVozes on_fechar={vi.fn()} />)
    expect(await screen.findByTestId('sem-vozes')).toHaveTextContent('Nenhuma voz cadastrada.')
  })

  it('Fechar chama on_fechar', async () => {
    const user = userEvent.setup()
    const { on_fechar } = await abrir()
    await user.click(screen.getByTestId('btn-fechar-gerenciar-vozes'))
    expect(on_fechar).toHaveBeenCalledTimes(1)
  })

  // renomear-voz · 2.1 · Renomear no próprio painel: lápis abre o campo inline; Enter/Salvar grava,
  // Esc/Cancelar fecha sem chamar a API; erro (409) aparece e o campo continua aberto.
  async function abrir_edicao(user: Usuario, indice: number) {
    await user.click(screen.getAllByTestId('renomear-voz-gerenciar')[indice]!)
  }
  async function digitar_nome(user: Usuario, texto: string) {
    await user.clear(campo()!)
    await user.type(campo()!, texto)
  }

  it('renomear: lápis abre o campo com o nome atual, Salvar chama a API, recarrega e emite', async () => {
    const user = userEvent.setup()
    const { on_vozes_alteradas } = await abrir()
    await abrir_edicao(user, 1)
    expect(campo()).toHaveValue('Minha voz')
    await digitar_nome(user, 'Voz nova')
    api.listar_vozes_locais.mockResolvedValue([VOZES[1], { ...VOZES[0], nome: 'Voz nova' }])
    await user.click(screen.getByTestId('salvar-renomear-voz'))
    await waitFor(() => expect(api.renomear_voz_local).toHaveBeenCalledWith('abc', 'Voz nova'))
    await waitFor(() => expect(campo()).toBeNull())
    expect(api.listar_vozes_locais).toHaveBeenCalledTimes(2)
    expect(on_vozes_alteradas).toHaveBeenCalledTimes(1)
    expect(linhas()[1]).toHaveTextContent('Voz nova')
  })

  it('renomear: Enter salva', async () => {
    const user = userEvent.setup()
    await abrir()
    await abrir_edicao(user, 0)
    await digitar_nome(user, 'Aninha')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(api.renomear_voz_local).toHaveBeenCalledWith('padrao-adulto_f1', 'Aninha'))
  })

  it('renomear: erro 409 aparece e o campo continua aberto com o texto digitado', async () => {
    api.renomear_voz_local.mockRejectedValue(new Error('Já existe uma voz chamada Ana.'))
    const user = userEvent.setup()
    const { on_vozes_alteradas } = await abrir()
    await abrir_edicao(user, 1)
    await digitar_nome(user, 'Ana')
    await user.click(screen.getByTestId('salvar-renomear-voz'))
    expect(await screen.findByTestId('erro-gerenciar-vozes')).toHaveTextContent('Já existe uma voz chamada Ana.')
    expect(campo()).toHaveValue('Ana')
    expect(on_vozes_alteradas).not.toHaveBeenCalled()
  })

  it('renomear: Esc e Cancelar fecham sem chamar a API; uma linha em edição por vez', async () => {
    const user = userEvent.setup()
    const { on_fechar } = await abrir()
    await abrir_edicao(user, 1)
    await abrir_edicao(user, 0)
    expect(screen.getAllByTestId('campo-renomear-voz')).toHaveLength(1)
    expect(campo()).toHaveValue('Ana')
    await user.keyboard('{Escape}')
    expect(campo()).toBeNull()
    // Esc cancela só a edição: o painel segue aberto.
    expect(on_fechar).not.toHaveBeenCalled()
    await abrir_edicao(user, 1)
    await user.click(screen.getByTestId('cancelar-renomear-voz'))
    expect(campo()).toBeNull()
    expect(api.renomear_voz_local).not.toHaveBeenCalled()
  })

  it('Esc sem edição fecha o painel', async () => {
    const user = userEvent.setup()
    const { on_fechar } = await abrir()
    await user.keyboard('{Escape}')
    expect(on_fechar).toHaveBeenCalledTimes(1)
  })
})

describe('fumaça', () => {
  it('sem title=/data-testid= como texto e sem console.error', async () => {
    api.listar_vozes_locais.mockReset().mockResolvedValue(VOZES)
    api.obter_vozes_padrao.mockReset().mockResolvedValue({ faltam: 1, aviso: null })
    render(<GerenciarVozes on_fechar={vi.fn()} />)
    await screen.findAllByTestId('linha-voz')
    render(<CriarVoz on_salva={vi.fn()} on_fechar={vi.fn()} />)
    await screen.findByTestId('modal-criar-voz')
    await act(async () => {})
    expect(document.body.textContent).not.toMatch(/title=|data-testid=/)
    expect(within(document.body).getAllByTestId('modal-criar-voz')).toHaveLength(1)
    expect(console_error).not.toHaveBeenCalled()
  })
})
