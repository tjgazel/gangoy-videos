// frontend-react · 5.3 · VozConfig (React): reproduz voz_config, vozes_padrao_aviso e o botão "Criar voz" de
// criar_voz de testes/ui. (voz_api_provedores testa só `@/api`, sem componente.)
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  obter_vozes_padrao: vi.fn(),
  restaurar_vozes_padrao: vi.fn(),
  fechar_aviso_vozes_padrao: vi.fn(),
  criar_voz_desenhada: vi.fn(),
  previa_voz_desenhada: vi.fn(),
  listar_modelos_ollama: vi.fn(async () => []),
  excluir_voz_local: vi.fn(),
}))
vi.mock('@/api', async (original) => ({ ...(await original<object>()), ...api }))
vi.mock('@/componentes/voz/previa_voz', () => ({ tocar_previa: vi.fn(), limpar_cache_previas: vi.fn() }))

import type { Personagem } from '@/api'
import { VozConfig, type VozConfigProps } from '@/componentes/voz/voz_config'
import { reiniciar_projeto_atual, useProjetoAtualStore } from '@/stores/projeto_atual'

const vozes = [
  { id: 'voxcpm/padrao-adulto_f1', nome: 'Dora' },
  { id: 'voxcpm/padrao-adulto_m1', nome: 'Alex' },
  { id: 'voxcpm/padrao-idoso_m1', nome: 'Vovô' },
]
const personagens = [
  { id: 'c1', projeto_id: 'p1', nome: 'Lia', descricao_visual: '', voz: 'voxcpm/padrao-adulto_m1' },
  { id: 'c2', projeto_id: 'p1', nome: 'Davi', descricao_visual: '', voz: null },
] as unknown as Personagem[]

let console_error: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.clearAllMocks()
  reiniciar_projeto_atual()
  api.obter_vozes_padrao.mockReset().mockResolvedValue({ faltam: 0, aviso: null })
  api.restaurar_vozes_padrao.mockReset().mockResolvedValue([{ id: 'padrao-adulto_f1' }])
  api.fechar_aviso_vozes_padrao.mockReset().mockResolvedValue(undefined)
  api.listar_modelos_ollama.mockReset().mockResolvedValue([])
  console_error = vi.spyOn(console, 'error').mockImplementation(() => {})
})

function props(extra: Partial<VozConfigProps> = {}): VozConfigProps {
  return {
    modo: 'narrado', voz_narrador: 'voxcpm/padrao-adulto_f1', personagens, vozes,
    salvar_modo: vi.fn(async () => {}), salvar_voz_narrador: vi.fn(async () => {}), salvar_voz_personagem: vi.fn(async () => {}),
    on_vozes_alteradas: vi.fn(), ...extra,
  }
}
async function montar(extra: Partial<VozConfigProps> = {}) {
  const p = props(extra)
  const r = render(<VozConfig {...p} />)
  // O estado das vozes padrão é lido ao montar: espera assentar para não gerar atualização fora de act.
  await waitFor(() => expect(api.obter_vozes_padrao).toHaveBeenCalled())
  return { ...r, p }
}
const combos = () => screen.getAllByRole('combobox')
async function escolher(user: ReturnType<typeof userEvent.setup>, indice: number, nome: string) {
  await user.click(combos()[indice]!)
  await user.click(await screen.findByRole('option', { name: new RegExp(`^${nome}`) }))
}

describe('voz_config', () => {
  // apagar-serie · 2.4 (D8): sem lixeira nos seletores; voz só se apaga pelo "Gerenciar vozes".
  it('nenhuma opção dos seletores tem lixeira (excluir-voz)', async () => {
    const user = userEvent.setup()
    await montar({ modo: 'personagens' })
    for (let i = 0; i < 3; i++) {
      await user.click(combos()[i]!)
      const lista = await screen.findByRole('listbox')
      expect(within(lista).getAllByTestId('nome-voz').length).toBeGreaterThan(0)
      expect(within(lista).queryAllByTestId('excluir-voz')).toHaveLength(0)
      await user.keyboard('{Escape}')
    }
  })

  it('rollback_modo_em_erro', async () => {
    const user = userEvent.setup()
    const salvar_modo = vi.fn(async () => { throw new Error('Falha ao salvar o modo') })
    await montar({ salvar_modo })
    await user.click(screen.getByRole('radio', { name: 'Personagens' }))
    await waitFor(() => expect(salvar_modo).toHaveBeenCalledWith('personagens'))
    expect(await screen.findByTestId('erro-config')).toHaveTextContent('Falha ao salvar o modo')
    expect(screen.getByRole('radio', { name: 'Narrado' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Personagens' })).not.toBeChecked()
  })

  it('trocar o modo com sucesso salva e mostra os personagens', async () => {
    const user = userEvent.setup()
    const salvar_modo = vi.fn(async () => {})
    await montar({ salvar_modo })
    await user.click(screen.getByRole('radio', { name: 'Personagens' }))
    await waitFor(() => expect(salvar_modo).toHaveBeenCalledWith('personagens'))
    expect(screen.getByRole('radio', { name: 'Personagens' })).toBeChecked()
    expect(combos()).toHaveLength(3)
  })

  it('rollback_voz_narrador_em_erro', async () => {
    const user = userEvent.setup()
    const salvar_voz_narrador = vi.fn(async () => { throw new Error('Falha ao salvar a voz') })
    await montar({ salvar_voz_narrador })
    await escolher(user, 0, 'Vovô')
    await waitFor(() => expect(salvar_voz_narrador).toHaveBeenCalledWith('voxcpm/padrao-idoso_m1'))
    expect(await screen.findByTestId('erro-config')).toHaveTextContent('Falha ao salvar a voz')
    expect(screen.getByTestId('select-voz-narrador')).toHaveTextContent('Dora')
  })

  it('mostra_voz_por_personagem_no_modo_personagens', async () => {
    const user = userEvent.setup()
    const salvar_voz_personagem = vi.fn(async () => { throw new Error('Falha ao salvar a voz de Lia') })
    await montar({ modo: 'personagens', salvar_voz_personagem })
    // O narrador também fala no modo personagens: o seletor dele vem primeiro, depois um por personagem.
    expect(screen.getByTestId('select-voz-narrador')).toBeInTheDocument()
    expect(combos()).toHaveLength(3)
    expect(combos()[1]).toHaveTextContent('Alex')
    expect(screen.getByTestId('select-voz-p-0')).toBe(combos()[1])
    await escolher(user, 1, 'Vovô')
    await waitFor(() => expect(salvar_voz_personagem).toHaveBeenCalledWith('c1', 'voxcpm/padrao-idoso_m1'))
    // rollback: volta ao valor anterior e avisa
    expect(await screen.findByTestId('erro-config')).toHaveTextContent('Falha ao salvar a voz de Lia')
    expect(combos()[1]).toHaveTextContent('Alex')
  })

  it('personagem sem voz salva mostra a 1ª voz como padrão e gravar essa mesma voz salva', async () => {
    const user = userEvent.setup()
    const salvar_voz_personagem = vi.fn(async () => {})
    await montar({ modo: 'personagens', salvar_voz_personagem })
    expect(combos()[2]).toHaveTextContent('Dora')
    // Dora é a voz do narrador: fica desativada; a escolha vale para outra voz livre.
    await escolher(user, 2, 'Vovô')
    await waitFor(() => expect(salvar_voz_personagem).toHaveBeenCalledWith('c2', 'voxcpm/padrao-idoso_m1'))
    expect(combos()[2]).toHaveTextContent('Vovô')
  })

  it('voz do narrador e dos outros personagens ficam desativadas nos seletores', async () => {
    const user = userEvent.setup()
    await montar({ modo: 'personagens' })
    await user.click(combos()[1]!)
    const lista = await screen.findByRole('listbox')
    const dora = within(lista).getAllByRole('option').find((o) => o.textContent?.startsWith('Dora'))!
    expect(dora).toHaveAttribute('aria-disabled', 'true')
    expect(dora).toHaveTextContent('em uso pelo narrador')
  })

  it('usa_seletor_voz_no_narrador_e_nos_personagens', async () => {
    const a = await montar()
    expect(screen.getAllByTestId('ouvir-voz')).toHaveLength(1)
    a.unmount()
    await montar({ modo: 'personagens' })
    expect(screen.getAllByTestId('ouvir-voz')).toHaveLength(3)
  })

  it('narrador_salva_a_voz_no_modo_personagens', async () => {
    const user = userEvent.setup()
    const salvar_voz_narrador = vi.fn(async () => {})
    await montar({ modo: 'personagens', salvar_voz_narrador })
    await escolher(user, 0, 'Vovô')
    await waitFor(() => expect(salvar_voz_narrador).toHaveBeenCalledWith('voxcpm/padrao-idoso_m1'))
  })

  it('sem vozes: seletores desativados e aviso de motor ausente', async () => {
    await montar({ vozes: [] })
    expect(screen.getByTestId('select-voz-narrador')).toBeDisabled()
    expect(screen.getByTestId('notica-sem-motor')).toHaveTextContent('Nenhuma voz disponível. Instale o VoxCPM2')
  })

  it('desabilitado desativa o modo, os seletores e os botões', async () => {
    await montar({ desabilitado: true })
    expect(screen.getByRole('radio', { name: 'Narrado' })).toBeDisabled()
    expect(screen.getByTestId('select-voz-narrador')).toBeDisabled()
    expect(screen.getByTestId('btn-criar-voz')).toBeDisabled()
  })

  it('props que mudam (modo e narrador) atualizam o estado local', async () => {
    const a = await montar()
    a.rerender(<VozConfig {...a.p} modo="personagens" voz_narrador="voxcpm/padrao-adulto_m1" />)
    expect(screen.getByRole('radio', { name: 'Personagens' })).toBeChecked()
    expect(screen.getByTestId('select-voz-narrador')).toHaveTextContent('Alex')
  })
})

// vozes-padrao · 4.5 · Aviso e restauração das vozes padrão na configuração de voz.
describe('vozes padrão na configuração de voz', () => {
  const pe = { personagens: [], vozes: [{ id: 'voxcpm/padrao-narrador_f', nome: 'Narradora' }], voz_narrador: 'voxcpm/padrao-narrador_f' }
  const botao = () => screen.getByTestId('btn-restaurar-vozes-padrao')

  it('Restaurar pela tela: chama a restauração, recarrega a lista e o botão fica desabilitado', async () => {
    const user = userEvent.setup()
    api.obter_vozes_padrao.mockResolvedValue({ faltam: 1, aviso: 'visto' })
    const { p } = await montar(pe)
    await waitFor(() => expect(botao()).toBeEnabled())
    expect(botao()).toHaveTextContent('Restaurar vozes padrão')
    expect(screen.queryByTestId('aviso-vozes-padrao')).toBeNull()
    await user.click(botao())
    await waitFor(() => expect(api.restaurar_vozes_padrao).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(botao()).toBeDisabled())
    expect(p.on_vozes_alteradas).toHaveBeenCalledTimes(1)
  })

  it('sem voz padrão faltando, o botão nasce desabilitado', async () => {
    await montar(pe)
    expect(botao()).toBeDisabled()
  })

  it('Fechar o aviso: marca como visto pela API e o aviso some', async () => {
    const user = userEvent.setup()
    api.obter_vozes_padrao.mockResolvedValue({ faltam: 0, aviso: 'pendente' })
    await montar(pe)
    expect(await screen.findByTestId('aviso-vozes-padrao')).toHaveTextContent('Há vozes padrão novas prontas para usar, em português e em inglês.')
    await user.click(screen.getByTestId('fechar-aviso-vozes-padrao'))
    await waitFor(() => expect(api.fechar_aviso_vozes_padrao).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('aviso-vozes-padrao')).toBeNull()
  })

  it('erro ao restaurar aparece em erro-config', async () => {
    const user = userEvent.setup()
    api.obter_vozes_padrao.mockResolvedValue({ faltam: 2, aviso: null })
    api.restaurar_vozes_padrao.mockRejectedValue(new Error('Sem rede'))
    await montar(pe)
    await waitFor(() => expect(botao()).toBeEnabled())
    await user.click(botao())
    expect(await screen.findByTestId('erro-config')).toHaveTextContent('Sem rede')
  })

  it('falha ao ler o estado das vozes padrão não bloqueia: some só o aviso', async () => {
    api.obter_vozes_padrao.mockRejectedValue(new Error('x'))
    await montar(pe)
    await waitFor(() => expect(botao()).toBeDisabled())
    expect(screen.queryByTestId('aviso-vozes-padrao')).toBeNull()
  })
})

// vozes-gratis · 4.2 · Botão "Criar voz" abre o diálogo e, ao salvar, pede para o pai recarregar o catálogo.
describe('voz_config · botão Criar voz', () => {
  it('salvar no diálogo fecha e pede para o seletor recarregar o catálogo', async () => {
    const user = userEvent.setup()
    useProjetoAtualStore.setState({ projeto: { id: 'p1' } as never })
    let n = 0
    api.previa_voz_desenhada.mockReset().mockImplementation(async (c: { semente?: number; descricao: string }) => {
      n++
      return { semente: c.semente ?? 100 + n, wav_base64: `W${n}`, descricao_modelo: c.descricao }
    })
    api.criar_voz_desenhada.mockReset().mockResolvedValue({ voz: { id: 'lia', voz_id: 'voxcpm/lia' } })
    const { p } = await montar({ modo: 'narrado', personagens: [], vozes: [{ id: 'voxcpm/padrao-narrador_f', nome: 'Narradora' }], voz_narrador: 'voxcpm/padrao-narrador_f' })
    expect(screen.queryByTestId('modal-criar-voz')).toBeNull()
    await user.click(screen.getByTestId('btn-criar-voz'))
    expect(await screen.findByTestId('modal-criar-voz')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Nome'), 'Lia')
    await user.type(screen.getByLabelText('Descrição da voz'), 'voz feminina suave')
    await user.click(screen.getByTestId('btn-ouvir'))
    await screen.findByTestId('variacao-C')
    await user.click(screen.getByTestId('btn-salvar-desenhada'))
    await waitFor(() => expect(screen.queryByTestId('modal-criar-voz')).toBeNull())
    expect(api.criar_voz_desenhada.mock.calls[0]![0].semente).toBe(101)
    expect(p.on_vozes_alteradas).toHaveBeenCalledTimes(1)
  })
})

describe('fumaça', () => {
  it('sem title=/data-testid= como texto e sem console.error', async () => {
    api.obter_vozes_padrao.mockResolvedValue({ faltam: 1, aviso: 'pendente' })
    const { container } = await montar({ modo: 'personagens' })
    await screen.findByTestId('aviso-vozes-padrao')
    expect(container.textContent).not.toMatch(/title=|data-testid=/)
    expect(console_error).not.toHaveBeenCalled()
  })
})
