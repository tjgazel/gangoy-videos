// Tarefa 6.4 (frontend-react) · etapa Personagens e card_personagem (porte de testes/ui/etapa_personagens,
// etapas_lista e card_personagem).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  listar_personagens: vi.fn(),
  obter_pipeline: vi.fn(),
  listar_vozes: vi.fn(),
  uso_vozes: vi.fn(),
  criar_personagem: vi.fn(),
  atualizar_personagem: vi.fn(),
  previa_voz: vi.fn(),
  traduzir_campo: vi.fn(),
  listar_modelos_ollama: vi.fn(),
  gerar_voz_automatica: vi.fn(),
  gerar_referencias_faltantes: vi.fn(),
}))
vi.mock('@/api', async (original) => ({ ...(await original<typeof import('@/api')>()), ...api }))

// O diálogo Criar voz tem testes próprios (voz/vozes): aqui só os eventos que o card trata.
const criar_voz = vi.hoisted(() => ({ props: null as null | Record<string, unknown> }))
vi.mock('@/componentes/voz/criar_voz', () => ({
  CriarVoz: (p: { genero_inicial?: string | null; faixa_inicial?: string | null; on_salva: (v: object) => void; on_fechar: () => void }) => {
    criar_voz.props = p
    return (
      <div data-testid="criar-voz-falso">
        <button onClick={() => p.on_salva({ id: 'rui', voz_id: 'voxcpm/rui' })}>salvar-falso</button>
        <button onClick={p.on_fechar}>fechar-falso</button>
      </div>
    )
  },
}))

import { ErroApi, type Personagem } from '@/api'
import { CardPersonagem, type CardPersonagemProps } from '@/componentes/serie/card_personagem'
import EtapaPersonagens from '@/telas/projeto/etapa_personagens'
import { reiniciar_fila, useFilaStore } from '@/stores/fila'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'

let erro: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  erro = vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.values(api).forEach((f) => f.mockReset())
  api.obter_pipeline.mockResolvedValue({ etapas: [] })
  api.listar_vozes.mockResolvedValue([])
  api.uso_vozes.mockResolvedValue([])
  api.listar_modelos_ollama.mockResolvedValue([])
  reiniciar_projeto_atual()
  reiniciar_fila()
  vi.stubGlobal('Audio', class { src = ''; play = async () => {}; pause() {} })
  URL.createObjectURL = vi.fn(() => 'blob:falso')
})
afterEach(() => {
  expect(erro).not.toHaveBeenCalled()
  erro.mockRestore()
})

function sem_vazamento(c: HTMLElement) {
  expect(c.textContent).not.toContain('title=')
  expect(c.textContent).not.toContain('data-testid=')
}

function pers(id: string, nome: string, origem: 'modelo' | 'usuario', extra: Partial<Personagem> = {}): Personagem {
  return {
    id, projeto_id: 'p1', nome, descricao_visual: `Visual de ${nome}`, seed: 's', voz: null,
    genero: null, tipo: 'personagem', faixa_etaria: null, origem, criado_em: 1,
    referencia: { aprovada: false, url: null, indice: null, desatualizada: false, candidatas: [], gerando: false }, ...extra,
  } as Personagem
}

// ---------------------------------------------------------------------------------------------------
// etapa_personagens
// ---------------------------------------------------------------------------------------------------
async function montar_etapa(lista: Personagem[]) {
  api.listar_personagens.mockResolvedValue(lista)
  useProjetoAtualStore.setState({ id: 'p1', personagens: lista.filter((p) => !p.tipo || p.tipo === 'personagem'), fichas: lista })
  const r = render(<EtapaPersonagens />)
  await waitFor(() => expect(api.listar_personagens).toHaveBeenCalledWith('p1'))
  await waitFor(() => expect(api.uso_vozes).toHaveBeenCalled())
  return r
}

describe('etapa_personagens', () => {
  it('ao abrir, recarrega os personagens do servidor (a store pode estar velha após um enredo)', async () => {
    const velho = pers('a', 'Lia', 'usuario')
    const novo = { ...velho, descricao_visual: 'Capa de chuva amarela' }
    api.listar_personagens.mockResolvedValue([novo])
    useProjetoAtualStore.setState({ id: 'p1', personagens: [velho], fichas: [velho] })
    render(<EtapaPersonagens />)
    expect(api.listar_personagens).toHaveBeenCalledWith('p1')
    await waitFor(() => expect(screen.getByTestId('personagem-a-visual-pt')).toHaveValue('Capa de chuva amarela'))
  })

  it('renderiza um card_personagem por personagem', async () => {
    const { container } = await montar_etapa([pers('a', 'Ana', 'modelo'), pers('b', 'Bia', 'usuario')])
    expect(screen.getAllByTestId('card-personagem')).toHaveLength(2)
    sem_vazamento(container)
  })

  it('mostra nome e visual', async () => {
    await montar_etapa([pers('x', 'Ana', 'modelo', { descricao_visual: 'cabelo ruivo' })])
    expect(screen.getByTestId('etapa-personagens')).toHaveTextContent('Ana')
    expect(screen.getByTestId('personagem-x-visual-pt')).toHaveValue('cabelo ruivo')
  })

  it('Adicionar, nome Caio e Confirmar cria o personagem e o card aparece com o chip Você', async () => {
    const user = userEvent.setup()
    await montar_etapa([pers('a', 'Ana', 'modelo')])
    api.criar_personagem.mockResolvedValue(pers('c', 'Caio', 'usuario'))
    api.listar_personagens.mockResolvedValue([pers('a', 'Ana', 'modelo'), pers('c', 'Caio', 'usuario')])

    await user.click(screen.getByTestId('personagem-adicionar'))
    await user.type(screen.getByTestId('novo-personagem-nome'), 'Caio')
    await user.click(screen.getByTestId('novo-personagem-confirmar'))

    await waitFor(() => expect(screen.getAllByTestId('card-personagem')).toHaveLength(2))
    expect(api.criar_personagem).toHaveBeenCalledWith('p1', { nome: 'Caio' })
    expect(within(screen.getAllByTestId('card-personagem')[1]!).getByTestId('personagem-origem')).toHaveTextContent('Você')
    expect(screen.queryByTestId('novo-personagem')).not.toBeInTheDocument()
  })

  it('Enter no nome confirma; Cancelar fecha o formulário; falha da API aparece no formulário', async () => {
    const user = userEvent.setup()
    await montar_etapa([])
    await user.click(screen.getByTestId('personagem-adicionar'))
    expect(screen.getByTestId('novo-personagem-confirmar')).toBeDisabled()
    api.criar_personagem.mockRejectedValue(new Error('Já existe um personagem chamado "Caio".'))
    await user.type(screen.getByTestId('novo-personagem-nome'), 'Caio{Enter}')
    expect(await screen.findByTestId('novo-personagem-erro')).toHaveTextContent('Já existe')
    await user.click(screen.getByTestId('novo-personagem-cancelar'))
    expect(screen.queryByTestId('novo-personagem')).not.toBeInTheDocument()
  })

  it('o gênero opcional vai junto na criação de personagem', async () => {
    const user = userEvent.setup()
    await montar_etapa([])
    api.criar_personagem.mockResolvedValue(pers('c', 'Caio', 'usuario'))
    await user.click(screen.getByTestId('personagem-adicionar'))
    await user.type(screen.getByTestId('novo-personagem-nome'), 'Caio')
    await user.click(screen.getByTestId('novo-personagem-genero'))
    await user.click(await screen.findByRole('option', { name: 'Masculino' }))
    await user.click(screen.getByTestId('novo-personagem-confirmar'))
    await waitFor(() => expect(api.criar_personagem).toHaveBeenCalledWith('p1', { nome: 'Caio', genero: 'masculino' }))
  })

  it('a lista vazia mostra o estado vazio com o botão Adicionar', async () => {
    await montar_etapa([])
    expect(screen.queryByTestId('card-personagem')).not.toBeInTheDocument()
    expect(screen.getByTestId('etapa-personagens')).toHaveTextContent('Nenhum personagem')
    expect(screen.getByTestId('personagem-adicionar')).toBeInTheDocument()
    expect(screen.getAllByTestId('estado-tela').length).toBeGreaterThan(0)
  })
})

describe('Objetos e cenários na etapa', () => {
  const leo = pers('l', 'Léo', 'modelo')
  const ovo = pers('o', 'Ovo', 'modelo', { tipo: 'objeto' })
  const cabana = pers('c', 'Cabana', 'modelo', { tipo: 'cenario' })

  it('cada ficha aparece na seção do seu tipo; o card do objeto não mostra gênero nem voz', async () => {
    await montar_etapa([leo, ovo, cabana])
    const sec = (t: string) => screen.getByTestId(`secao-${t}`)
    expect(sec('personagens')).toHaveTextContent('Personagens')
    expect(sec('personagens')).toHaveTextContent('Léo')
    expect(sec('personagens')).not.toHaveTextContent('Ovo')
    expect(sec('objetos')).toHaveTextContent('Objetos')
    expect(sec('objetos')).toHaveTextContent('Ovo')
    expect(sec('cenarios')).toHaveTextContent('Cenários')
    expect(sec('cenarios')).toHaveTextContent('Cabana')
    const card_ovo = within(sec('objetos')).getByTestId('card-personagem')
    expect(within(card_ovo).queryByTestId('personagem-genero')).not.toBeInTheDocument()
    expect(within(card_ovo).queryByTestId('personagem-voz')).not.toBeInTheDocument()
    expect(within(sec('personagens')).getByTestId('personagem-genero')).toBeInTheDocument()
  })

  it('Adicionar na seção Objetos cria com tipo objeto', async () => {
    const user = userEvent.setup()
    await montar_etapa([leo])
    expect(screen.getByTestId('secao-objetos')).toHaveTextContent('Nenhum objeto ainda.')
    expect(screen.getByTestId('secao-cenarios')).toHaveTextContent('Nenhum cenário ainda.')
    api.criar_personagem.mockResolvedValue(ovo)
    api.listar_personagens.mockResolvedValue([leo, ovo])
    await user.click(screen.getByTestId('objeto-adicionar'))
    await user.type(screen.getByTestId('novo-personagem-nome'), 'Ovo')
    expect(screen.queryByTestId('novo-personagem-genero')).not.toBeInTheDocument()
    await user.click(screen.getByTestId('novo-personagem-confirmar'))
    await waitFor(() => expect(api.criar_personagem).toHaveBeenCalledWith('p1', { nome: 'Ovo', tipo: 'objeto' }))
    await waitFor(() =>
      expect(within(screen.getByTestId('secao-objetos')).getAllByTestId('card-personagem')).toHaveLength(1),
    )
  })

  it('um objeto fica em fichas e não em personagens', async () => {
    await montar_etapa([leo, ovo, cabana])
    await waitFor(() => expect(useProjetoAtualStore.getState().fichas).toHaveLength(3))
    expect(useProjetoAtualStore.getState().personagens.map((p) => p.id)).toEqual(['l'])
  })

  it('salvar no card persiste pelo PATCH e recarrega personagens e uso das vozes', async () => {
    const user = userEvent.setup()
    await montar_etapa([leo])
    api.atualizar_personagem.mockResolvedValue(undefined)
    await user.clear(screen.getByTestId('personagem-nome'))
    await user.type(screen.getByTestId('personagem-nome'), 'Léo II')
    const antes = api.uso_vozes.mock.calls.length
    await user.click(screen.getByTestId('personagem-salvar'))
    await waitFor(() => expect(api.atualizar_personagem).toHaveBeenCalledWith('l', { nome: 'Léo II' }))
    await waitFor(() => expect(api.uso_vozes.mock.calls.length).toBeGreaterThan(antes))
  })
})

// ---------------------------------------------------------------------------------------------------
// card_personagem
// ---------------------------------------------------------------------------------------------------
const ana: Personagem = {
  id: 'p1', projeto_id: 'proj', nome: 'Ana', descricao_visual: 'Cabelo ruivo', descricao_visual_en: 'Red hair',
  seed: '123', voz: null, genero: 'feminino', tipo: 'personagem', faixa_etaria: null, origem: 'modelo', criado_em: 1,
  referencia: { aprovada: false, url: null, indice: null, desatualizada: false, candidatas: [], gerando: false },
} as Personagem

const vozes = [
  { id: 'pm_alex', nome: 'Alex', genero: 'masculino' },
  { id: 'voxcpm/padrao-adulto_f1', nome: 'Dora', genero: 'feminino' },
  { id: 'pm_santa', nome: 'Santa', genero: 'masculino' },
  { id: 'pf_ines', nome: 'Inês', genero: 'feminino' },
] as CardPersonagemProps['vozes']

function montar_card(extra: Partial<CardPersonagemProps> = {}) {
  const salvar = vi.fn().mockResolvedValue(undefined)
  const on_vozes_alteradas = vi.fn()
  const r = render(<CardPersonagem personagem={ana} vozes={vozes} salvar={salvar} on_vozes_alteradas={on_vozes_alteradas} {...extra} />)
  const rerender = (p: Partial<CardPersonagemProps>) =>
    r.rerender(<CardPersonagem personagem={ana} vozes={vozes} salvar={salvar} on_vozes_alteradas={on_vozes_alteradas} {...extra} {...p} />)
  return { ...r, salvar, on_vozes_alteradas, rerender }
}

async function nomes_da_lista(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('combobox', { name: 'Voz' }))
  const lista = await screen.findByRole('listbox')
  return within(lista).getAllByTestId('nome-voz').map((n) => n.textContent?.trim())
}

describe('card_personagem', () => {
  it('o avatar mostra a inicial do nome', () => {
    const { container } = montar_card()
    expect(screen.getByTestId('personagem-avatar')).toHaveTextContent('A')
    sem_vazamento(container)
  })

  it('o chip mostra "Modelo" para origem modelo e "Você" para usuario', () => {
    const { unmount } = montar_card()
    expect(screen.getByTestId('personagem-origem')).toHaveTextContent('Modelo')
    unmount()
    montar_card({ personagem: { ...ana, origem: 'usuario' } })
    expect(screen.getByTestId('personagem-origem')).toHaveTextContent('Você')
  })

  it('mudar só a descrição e clicar em "Salvar" envia só descricao_visual', async () => {
    const user = userEvent.setup()
    const { salvar } = montar_card()
    expect(screen.getByTestId('personagem-salvar')).toBeDisabled()
    const campo = screen.getByTestId('personagem-p1-visual-pt')
    await user.clear(campo)
    await user.type(campo, 'Cabelo azul')
    await user.click(screen.getByTestId('personagem-salvar'))
    expect(salvar).toHaveBeenCalledTimes(1)
    expect(salvar).toHaveBeenCalledWith({ descricao_visual: 'Cabelo azul' })
  })

  it('a ficha é um par "Ficha": salvar envia os dois lados e traduzir chama a API', async () => {
    const user = userEvent.setup()
    api.traduzir_campo.mockResolvedValue({ jobs: [] })
    const { salvar, rerender } = montar_card()
    expect(screen.getByText('Ficha · Português')).toBeInTheDocument()
    const pt = screen.getByTestId('personagem-p1-visual-pt')
    const en = screen.getByTestId('personagem-p1-visual-en')
    await user.clear(pt)
    await user.type(pt, 'Cabelo azul')
    await user.clear(en)
    await user.type(en, 'Blue hair')
    expect(screen.getByTestId('personagem-p1-visual-pt-en')).toBeDisabled()
    await user.click(screen.getByTestId('personagem-salvar'))
    expect(salvar).toHaveBeenCalledWith({ descricao_visual: 'Cabelo azul', descricao_visual_en: 'Blue hair' })
    rerender({ personagem: { ...ana, descricao_visual: 'Cabelo azul', descricao_visual_en: 'Blue hair' } })
    await user.click(screen.getByTestId('personagem-p1-visual-pt-en'))
    expect(api.traduzir_campo).toHaveBeenCalledWith('proj', { alvo: 'personagem', chave: 'p1', campo: 'visual', direcao: 'pt_en' })
  })

  it('o seletor mostra só as vozes do gênero do personagem', async () => {
    const user = userEvent.setup()
    montar_card()
    expect(await nomes_da_lista(user)).toEqual(['Dora', 'Inês'])
  })

  it('vozes pt-BR vêm antes das de outros idiomas, só do gênero do personagem', async () => {
    const user = userEvent.setup()
    montar_card({
      vozes: [
        { id: 'af_bella', nome: 'Af Bella', genero: 'feminino' },
        { id: 'am_adam', nome: 'Am Adam', genero: 'masculino' },
        { id: 'pm_alex', nome: 'Pm Alex', genero: 'masculino' },
        { id: 'voxcpm/padrao-adulto_f1', nome: 'Pf Dora', genero: 'feminino' },
      ] as CardPersonagemProps['vozes'],
    })
    expect(await nomes_da_lista(user)).toEqual(['Pf Dora', 'Af Bella'])
  })

  it('genero_trocado_no_card: a lista segue o gênero escolhido, antes de salvar', async () => {
    const user = userEvent.setup()
    montar_card()
    await user.click(screen.getByTestId('personagem-genero'))
    await user.click(await screen.findByRole('option', { name: 'Masculino' }))
    expect(await nomes_da_lista(user)).toEqual(['Alex', 'Santa'])
  })

  it('um erro da API (409) aparece no card e o campo volta ao valor salvo', async () => {
    const user = userEvent.setup()
    const salvar = vi.fn().mockRejectedValue(new Error('Já existe um personagem chamado "Bia".'))
    montar_card({ salvar })
    const nome = screen.getByTestId('personagem-nome')
    await user.clear(nome)
    await user.type(nome, 'Bia')
    await user.click(screen.getByTestId('personagem-salvar'))
    expect(await screen.findByTestId('personagem-erro')).toHaveTextContent('Já existe um personagem')
    expect(screen.getByTestId('personagem-nome')).toHaveValue('Ana')
  })

  it('renderiza o seletor_voz e ouvir a prévia não marca o card como alterado', async () => {
    const user = userEvent.setup()
    api.previa_voz.mockResolvedValue(new Blob(['x']))
    montar_card({ personagem: { ...ana, voz: 'voxcpm/padrao-adulto_f1' } })
    expect(screen.getByRole('combobox', { name: 'Voz' })).toBeInTheDocument()
    await user.click(screen.getByTestId('ouvir-voz'))
    await waitFor(() => expect(api.previa_voz).toHaveBeenCalledWith('voxcpm/padrao-adulto_f1'))
    expect(screen.getByTestId('personagem-salvar')).toBeDisabled()
  })

  it('Faixa etária e vozes infantis: marcar "Criança" envia faixa_etaria e o seletor lista as masculinas, padrão na ordem da lista', async () => {
    const user = userEvent.setup()
    const leo = { ...ana, id: 'p2', nome: 'Léo', genero: 'masculino', tipo: 'personagem', faixa_etaria: null } as Personagem
    const banco = [
      { id: 'voxcpm/padrao-adulto_m1', nome: 'Alex', genero: 'masculino', faixa_etaria: 'adulto' },
      { id: 'voxcpm/padrao-crianca_m2', nome: 'Kid', genero: 'masculino', faixa_etaria: 'crianca' },
      { id: 'voxcpm/padrao-adulto_f1', nome: 'Dora', genero: 'feminino', faixa_etaria: 'adulto' },
      { id: 'voxcpm/padrao-crianca_m1', nome: 'Mini', genero: 'masculino', faixa_etaria: 'crianca' },
    ] as CardPersonagemProps['vozes']
    const { salvar } = montar_card({ personagem: leo, vozes: banco })
    expect(screen.getByTestId('personagem-faixa')).toHaveTextContent('Adulto')
    await user.click(screen.getByTestId('personagem-faixa'))
    await user.click(await screen.findByRole('option', { name: 'Criança' }))
    await user.click(screen.getByTestId('personagem-salvar'))
    expect(salvar).toHaveBeenCalledWith({ faixa_etaria: 'crianca' })
    await user.click(screen.getByRole('combobox', { name: 'Voz' }))
    const lista = await screen.findByRole('listbox')
    expect(within(lista).getAllByTestId('nome-voz').map((n) => n.textContent?.trim())).toEqual(['Mini', 'Kid', 'Alex'])
    expect(within(lista).getAllByTestId('faixa-voz').map((n) => n.textContent?.trim())).toEqual(['Criança', 'Criança', 'Adulto'])
  })

  it('objeto não mostra a faixa etária', () => {
    montar_card({ personagem: { ...ana, tipo: 'objeto' } })
    expect(screen.queryByTestId('personagem-faixa')).not.toBeInTheDocument()
    expect(screen.getByTestId('personagem-icone-tipo')).toBeInTheDocument()
    expect(screen.queryByTestId('personagem-avatar')).not.toBeInTheDocument()
  })

  // voz-exclusiva-personagem · 5.2 · "Criar voz pelo cartão".
  const rui = { ...ana, id: 'p3', nome: 'Rui', genero: 'masculino', faixa_etaria: 'idoso', tipo: 'personagem' } as Personagem
  const com_modo = (modo_voz: 'personagens' | 'narrado', extra: object = {}) =>
    useProjetoAtualStore.setState({ projeto: { id: 'proj', modo_voz, ...extra } as never })

  it('sem voz no modo personagens mostra o chip "Sem voz" e o botão "Criar voz"', () => {
    const { rerender } = montar_card({ personagem: rui })
    expect(screen.queryByTestId('chip-sem-voz')).not.toBeInTheDocument()
    com_modo('personagens')
    rerender({ personagem: { ...rui } })
    expect(screen.getByTestId('chip-sem-voz')).toHaveTextContent('Sem voz')
    expect(screen.getByTestId('btn-criar-voz-personagem')).toBeInTheDocument()
    rerender({ personagem: { ...rui, voz: 'voxcpm/rui' } })
    expect(screen.queryByTestId('chip-sem-voz')).not.toBeInTheDocument()
    expect(screen.queryByTestId('btn-criar-voz-personagem')).not.toBeInTheDocument()
  })

  it('no modo narrado, ou para objeto, não mostra o chip nem o botão', () => {
    com_modo('narrado')
    const { unmount } = montar_card({ personagem: rui })
    expect(screen.queryByTestId('chip-sem-voz')).not.toBeInTheDocument()
    unmount()
    com_modo('personagens')
    montar_card({ personagem: { ...rui, tipo: 'objeto' } })
    expect(screen.queryByTestId('chip-sem-voz')).not.toBeInTheDocument()
    expect(screen.queryByTestId('btn-criar-voz-personagem')).not.toBeInTheDocument()
  })

  it('Criar voz abre o modal com gênero e faixa do personagem; salvar atribui voxcpm/<id> e recarrega', async () => {
    const user = userEvent.setup()
    com_modo('personagens')
    const { salvar, on_vozes_alteradas } = montar_card({ personagem: rui })
    expect(screen.queryByTestId('criar-voz-falso')).not.toBeInTheDocument()
    await user.click(screen.getByTestId('btn-criar-voz-personagem'))
    expect(criar_voz.props).toMatchObject({ genero_inicial: 'masculino', faixa_inicial: 'idoso' })
    await user.click(screen.getByText('salvar-falso'))
    await user.click(screen.getByText('fechar-falso'))
    await waitFor(() => expect(salvar).toHaveBeenCalledWith({ voz: 'voxcpm/rui' }))
    expect(on_vozes_alteradas).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('criar-voz-falso')).not.toBeInTheDocument()
  })

  it('erro ao atribuir a voz criada (409) aparece no card', async () => {
    const user = userEvent.setup()
    com_modo('personagens')
    const salvar = vi.fn().mockRejectedValue(new Error('A voz já é usada por "Ana".'))
    montar_card({ personagem: rui, salvar })
    await user.click(screen.getByTestId('btn-criar-voz-personagem'))
    await user.click(screen.getByText('salvar-falso'))
    expect(await screen.findByTestId('personagem-erro')).toHaveTextContent('já é usada por')
  })

  // vozes-ampliadas · 4.4 · Voz repetida (D9): chip com o nome do outro e "Criar voz" pelo cartão.
  const compartilhada = (id: string, nome: string, extra: Partial<Personagem> = {}) =>
    ({ ...rui, id, nome, genero: 'feminino', faixa_etaria: 'adulto', voz: 'voxcpm/padrao-adulto_f1', ...extra }) as Personagem

  it('Chip no cartão: "Voz repetida" com o nome do outro, só em quem divide a voz', () => {
    const a = compartilhada('pa', 'Ana')
    const e = compartilhada('pe', 'Eva')
    const b = compartilhada('pb', 'Bia', { voz: 'voxcpm/padrao-adulto_f2' })
    com_modo('personagens')
    useProjetoAtualStore.setState({ personagens: [a, e, b] as never })
    const { unmount } = montar_card({ personagem: a })
    expect(screen.getByTestId('chip-voz-repetida')).toHaveTextContent('Voz repetida')
    expect(screen.getByTestId('chip-voz-repetida')).toHaveTextContent('Eva')
    expect(screen.queryByTestId('chip-sem-voz')).not.toBeInTheDocument()
    expect(screen.getByTestId('btn-criar-voz-personagem')).toBeInTheDocument()
    unmount()
    montar_card({ personagem: e })
    expect(screen.getByTestId('chip-voz-repetida')).toHaveTextContent('Ana')
    cleanup()
    montar_card({ personagem: b })
    expect(screen.queryByTestId('chip-voz-repetida')).not.toBeInTheDocument()
    expect(screen.queryByTestId('btn-criar-voz-personagem')).not.toBeInTheDocument()
  })

  it('Criar voz pelo chip: abre com gênero e faixa, atribui a voz e o chip some dos dois cartões', async () => {
    const user = userEvent.setup()
    const a = compartilhada('pa', 'Ana')
    const e = compartilhada('pe', 'Eva')
    com_modo('personagens')
    useProjetoAtualStore.setState({ personagens: [a, e] as never })
    const salvar = vi.fn(async () => {
      useProjetoAtualStore.setState({ personagens: [a, { ...e, voz: 'voxcpm/rui' }] as never })
    })
    const dois = () => (
      <>
        <CardPersonagem personagem={useProjetoAtualStore.getState().personagens[0] as Personagem} vozes={vozes} salvar={vi.fn()} />
        <CardPersonagem personagem={useProjetoAtualStore.getState().personagens[1] as Personagem} vozes={vozes} salvar={salvar} />
      </>
    )
    const r = render(dois())
    expect(screen.getAllByTestId('chip-voz-repetida')).toHaveLength(2)
    await user.click(screen.getAllByTestId('btn-criar-voz-personagem')[1]!)
    expect(criar_voz.props).toMatchObject({ genero_inicial: 'feminino', faixa_inicial: 'adulto' })
    await user.click(screen.getByText('salvar-falso'))
    await waitFor(() => expect(salvar).toHaveBeenCalledWith({ voz: 'voxcpm/rui' }))
    r.rerender(dois())
    expect(screen.queryAllByTestId('chip-voz-repetida')).toHaveLength(0)
  })

  // vozes-automaticas · 4.3 · "Gerar voz pelo cartão do personagem" (D10).
  const job_voz = (status: string, extra: object = {}) =>
    ({ id: 'j1', nome: 'criar_voz_personagem', gpu: 'voz', prioridade: 'interativo', status, mensagem: null, sugestao: null, referencia: 'voz_auto:pa', ...extra }) as never

  it('Gerar voz: visível com "Voz repetida" e com "Sem voz"; ausente com voz própria', () => {
    com_modo('personagens')
    const a = compartilhada('pa', 'Ana')
    const e = compartilhada('pe', 'Eva')
    useProjetoAtualStore.setState({ personagens: [a, e] as never })
    const { unmount } = montar_card({ personagem: a })
    expect(screen.getByTestId('btn-gerar-voz-personagem')).toHaveTextContent('Gerar voz')
    unmount()
    useProjetoAtualStore.setState({ personagens: [] as never })
    const { unmount: u2 } = montar_card({ personagem: rui })
    expect(screen.getByTestId('btn-gerar-voz-personagem')).toBeInTheDocument()
    u2()
    montar_card({ personagem: { ...rui, voz: 'voxcpm/rui' } })
    expect(screen.queryByTestId('btn-gerar-voz-personagem')).not.toBeInTheDocument()
  })

  it('Gerar voz: pede a rota, troca por "Gerando voz…" com job ativo e recarrega ao concluir', async () => {
    const user = userEvent.setup()
    com_modo('personagens')
    const a = compartilhada('pa', 'Ana')
    const e = compartilhada('pe', 'Eva')
    const recarregar = vi.fn(async () => {})
    useProjetoAtualStore.setState({ personagens: [a, e] as never, recarregar_personagens: recarregar })
    api.gerar_voz_automatica.mockResolvedValue({ job: job_voz('pendente') })
    const { on_vozes_alteradas } = montar_card({ personagem: a })
    await user.click(screen.getByTestId('btn-gerar-voz-personagem'))
    expect(api.gerar_voz_automatica).toHaveBeenCalledWith('pa')
    const botao = await screen.findByTestId('btn-gerar-voz-personagem')
    await waitFor(() => expect(botao).toHaveTextContent('Gerando voz…'))
    expect(botao).toBeDisabled()
    act(() => { useFilaStore.getState().aplicar(job_voz('concluido')) })
    await waitFor(() => expect(recarregar).toHaveBeenCalledTimes(1))
    expect(on_vozes_alteradas).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('btn-gerar-voz-personagem')).toHaveTextContent('Gerar voz')
  })

  it('Gerar voz: erro da API (503) aparece no cartão', async () => {
    const user = userEvent.setup()
    com_modo('personagens')
    api.gerar_voz_automatica.mockRejectedValue(new Error('O VoxCPM2 não está instalado.'))
    montar_card({ personagem: rui })
    await user.click(screen.getByTestId('btn-gerar-voz-personagem'))
    expect(await screen.findByTestId('personagem-erro')).toHaveTextContent('VoxCPM2 não está instalado')
    expect(screen.getByTestId('btn-gerar-voz-personagem')).toHaveTextContent('Gerar voz')
  })

  // voz-exclusiva-personagem · 5.3 · "Voz em uso indisponível no seletor": o card monta o mapa pelo store.
  it('o seletor mostra as vozes do narrador e dos outros personagens como em uso', async () => {
    const user = userEvent.setup()
    com_modo('personagens', { voz_narrador: 'padrao-narrador_m1' })
    useProjetoAtualStore.setState({
      personagens: [
        { ...ana, voz: 'voxcpm/minha' },
        { ...rui, voz: 'voxcpm/padrao-adulto_f1', nome: 'Bia' },
      ] as never,
    })
    montar_card({
      personagem: { ...ana, voz: 'voxcpm/minha' },
      vozes: [
        { id: 'voxcpm/minha', nome: 'Minha', genero: 'feminino' },
        { id: 'voxcpm/padrao-adulto_f1', nome: 'Dora', genero: 'feminino' },
        { id: 'voxcpm/padrao-narrador_m1', nome: 'Narrador', genero: 'feminino' },
      ] as CardPersonagemProps['vozes'],
    })
    await user.click(screen.getByRole('combobox', { name: 'Voz' }))
    const lista = await screen.findByRole('listbox')
    expect(within(lista).getAllByTestId('em-uso').map((n) => n.textContent)).toEqual([
      'em uso por Bia', 'em uso pelo narrador',
    ])
  })

  it('ao concluir o job de tradução da ficha, recarrega os personagens', async () => {
    const { useFilaStore } = await import('@/stores/fila')
    api.listar_personagens.mockResolvedValue([ana])
    useProjetoAtualStore.setState({ id: 'proj' })
    // O SSE da fila chama os observadores; aqui o observador registrado pelo card é capturado e chamado.
    const observar = vi.spyOn(useFilaStore.getState(), 'observar')
    montar_card()
    const observador = observar.mock.calls[0]![0]
    const job = { id: 'j1', nome: 'traduzir', gpu: null, prioridade: 'interativo', mensagem: null, sugestao: null,
      referencia: 'traducao:proj:personagem:p1:visual', progresso: 0, etapa: null, cancelado_em: null, criado_em: 1 }
    act(() => { useFilaStore.getState().aplicar({ ...job, status: 'executando' } as never) })
    expect(screen.getByTestId('personagem-p1-visual-traduzindo')).toBeInTheDocument()
    observador({ ...job, status: 'concluido' } as never, 'executando')
    await waitFor(() => expect(api.listar_personagens).toHaveBeenCalledWith('proj'))
  })
})

// referencias-visuais · 5.2 · "Gerar as que faltam" na etapa Personagens.
describe('etapa_personagens: referências em lote', () => {
  const jobs_de = (id: string) => [1, 2, 3, 4].map((i) => ({ id: `${id}-${i}`, referencia: `ref_visual:${id}:${i}` }))

  it('Gerar as que faltam: cards das fichas com job entram em geração e a ficha pulada aparece com o motivo', async () => {
    const user = userEvent.setup()
    await montar_etapa([pers('a', 'Ana', 'modelo'), pers('b', 'Bia', 'usuario'), pers('c', 'Léo', 'usuario')])
    api.gerar_referencias_faltantes.mockResolvedValue({
      jobs: [...jobs_de('a'), ...jobs_de('b')],
      puladas: [{ id: 'c', nome: 'Léo', motivo: 'sem a descrição em inglês' }],
    })
    await user.click(screen.getByRole('button', { name: 'Gerar as que faltam' }))
    expect(api.gerar_referencias_faltantes).toHaveBeenCalledWith('p1')
    await waitFor(() => expect(screen.getAllByTestId('referencia-posicao-1')).toHaveLength(2))
    const [ca, cb, cc] = screen.getAllByTestId('card-personagem')
    expect(within(ca).getByTestId('referencia-posicao-1')).toBeInTheDocument()
    expect(within(cb).getByTestId('referencia-posicao-4')).toBeInTheDocument()
    expect(within(cc).queryByTestId('referencia-posicao-1')).toBeNull()
    const aviso = screen.getByTestId('referencias-puladas')
    expect(aviso).toHaveTextContent('Fichas puladas')
    expect(aviso).toHaveTextContent('Léo: sem a descrição em inglês')
  })

  it('kit Imagem ausente (422): mostra a mensagem e a sugestão da API e nenhum card entra em geração', async () => {
    const user = userEvent.setup()
    await montar_etapa([pers('a', 'Ana', 'modelo')])
    api.gerar_referencias_faltantes.mockRejectedValue(new ErroApi('O kit Imagem não está instalado.', undefined, 'Instale o kit na tela Modelos.'))
    await user.click(screen.getByRole('button', { name: 'Gerar as que faltam' }))
    const erro_etapa = await screen.findByTestId('referencias-erro')
    expect(erro_etapa).toHaveTextContent('O kit Imagem não está instalado.')
    expect(erro_etapa).toHaveTextContent('Instale o kit na tela Modelos.')
    expect(screen.queryByTestId('referencia-posicao-1')).toBeNull()
  })
})
