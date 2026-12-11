// frontend-react · 5.1 · SeletorVoz (React): reproduz seletor_voz, _continuidade, _excluir e _provedor de testes/ui.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { previa_voz } = vi.hoisted(() => ({ previa_voz: vi.fn() }))
vi.mock('@/api', async (original) => ({ ...(await original<object>()), previa_voz }))

import type { UsoVoz } from '@/api'
import type { VozSeletor } from '@/componentes/voz/ordem_vozes'
import { limpar_cache_previas } from '@/componentes/voz/previa_voz'
import { SeletorVoz, type SeletorVozProps } from '@/componentes/voz/seletor_voz'

const play = vi.fn(async () => {})
const pause = vi.fn()
class AudioFalso {
  src = ''
  play = play
  pause = pause
}

let console_error: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  limpar_cache_previas()
  previa_voz.mockReset().mockResolvedValue(new Blob(['x']))
  play.mockClear()
  pause.mockClear()
  vi.stubGlobal('Audio', AudioFalso)
  URL.createObjectURL = vi.fn(() => 'blob:falso')
  console_error = vi.spyOn(console, 'error').mockImplementation(() => {})
})

type Props = Partial<SeletorVozProps>
function montar(props: Props) {
  const on_change = vi.fn()
  const base: SeletorVozProps = { valor: null, items: [], label: 'Voz', on_change }
  const r = render(<SeletorVoz {...base} {...props} />)
  return { ...r, on_change, props: { ...base, ...props } }
}

async function abrir(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('combobox', { name: 'Voz' }))
  return await screen.findByRole('listbox')
}
const textos = (nos: HTMLElement[]) => nos.map((n) => n.textContent?.trim())
const opcao = (lista: HTMLElement, nome: string) =>
  within(lista).getAllByRole('option').find((o) => o.querySelector('[data-testid="nome-voz"]')?.textContent === nome) as HTMLElement

const items = [
  { id: 'voxcpm/padrao-adulto_f1', nome: 'Dora' },
  { id: 'voxcpm/mistura_lia', nome: 'Dora e Sara' },
]

describe('seletor_voz', () => {
  it('etiqueta_de_origem_em_cada_opcao', async () => {
    const user = userEvent.setup()
    montar({ valor: 'voxcpm/padrao-adulto_f1', items })
    const lista = await abrir(user)
    const chips = within(lista).getAllByTestId('origem-voz').map((c) => c.textContent?.trim())
    // vozes-padrao · 4.4 · Voz padrão (pelo id) e voz do usuário sem origem (Design).
    expect(chips).toEqual(['Padrão', 'Design'])
  })

  it('ouve_uma_opcao_da_lista', async () => {
    const user = userEvent.setup()
    const { on_change } = montar({ valor: 'voxcpm/padrao-adulto_f1', items })
    const lista = await abrir(user)
    const botoes = within(lista).getAllByTestId('previa-opcao')
    expect(botoes).toHaveLength(2)
    await user.click(botoes[1]!)
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1))
    expect(previa_voz).toHaveBeenCalledWith('voxcpm/mistura_lia')
    expect(on_change).not.toHaveBeenCalled()
    // A lista continua aberta: ouvir não escolhe a voz.
    expect(screen.getByRole('listbox')).toBeInTheDocument()
  })

  it('sem_voz_ouvir_desabilitado', () => {
    montar({ valor: null, items })
    expect(screen.getByTestId('ouvir-voz')).toBeDisabled()
  })

  it('cache_da_previa', async () => {
    const user = userEvent.setup()
    montar({ valor: 'voxcpm/padrao-adulto_f1', items })
    await user.click(screen.getByTestId('ouvir-voz'))
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1))
    await user.click(screen.getByTestId('ouvir-voz'))
    await waitFor(() => expect(play).toHaveBeenCalledTimes(2))
    expect(previa_voz).toHaveBeenCalledTimes(1)
  })

  it('escolher uma opção emite a troca', async () => {
    const user = userEvent.setup()
    const { on_change } = montar({ valor: 'voxcpm/padrao-adulto_f1', items })
    const lista = await abrir(user)
    await user.click(opcao(lista, 'Dora e Sara'))
    expect(on_change).toHaveBeenCalledWith('voxcpm/mistura_lia')
  })

  it('o data-testid vai ao campo e a classe ao contêiner', () => {
    const { container } = montar({ valor: null, items, 'data-testid': 'voz-x', className: 'minha-classe' })
    expect(screen.getByTestId('voz-x')).toHaveAttribute('role', 'combobox')
    expect(container.firstElementChild).toHaveClass('minha-classe')
  })
})

// voz-exclusiva-personagem · 5.3 · Voz em uso por outro personagem ou pelo narrador fica desativada.
describe('seletor_voz — voz em uso no projeto', () => {
  const tres = [
    { id: 'voxcpm/padrao-adulto_f1', nome: 'Dora' },
    { id: 'voxcpm/mistura_lia', nome: 'Dora e Sara' },
    { id: 'voxcpm/padrao-narrador_m1', nome: 'Narrador' },
  ]
  const desativada = (o: HTMLElement) => o.getAttribute('aria-disabled') === 'true' || o.hasAttribute('data-disabled')

  it('voz de outro personagem e do narrador desativadas com o dono', async () => {
    const user = userEvent.setup()
    montar({
      valor: 'voxcpm/mistura_lia',
      items: tres,
      // Ids sem prefixo também valem.
      em_uso: { 'padrao-adulto_f1': 'em uso por Ana', 'voxcpm/padrao-narrador_m1': 'em uso pelo narrador' },
    })
    const lista = await abrir(user)
    expect(within(lista).getAllByRole('option')).toHaveLength(3)
    expect(desativada(opcao(lista, 'Dora'))).toBe(true)
    expect(opcao(lista, 'Dora').textContent).toContain('em uso por Ana')
    expect(desativada(opcao(lista, 'Narrador'))).toBe(true)
    expect(opcao(lista, 'Narrador').textContent).toContain('em uso pelo narrador')
    // A voz atual do próprio personagem continua selecionável.
    expect(desativada(opcao(lista, 'Dora e Sara'))).toBe(false)
    expect(opcao(lista, 'Dora e Sara').textContent).not.toContain('em uso')
  })

  it('a voz atual do próprio personagem segue selecionável mesmo no mapa', async () => {
    const user = userEvent.setup()
    montar({ valor: 'padrao-adulto_f1', items: tres, em_uso: { 'voxcpm/padrao-adulto_f1': 'em uso por Ana' } })
    const lista = await abrir(user)
    expect(desativada(opcao(lista, 'Dora'))).toBe(false)
    expect(opcao(lista, 'Dora').textContent).not.toContain('em uso por')
  })

  it('sem em_uso nada muda', async () => {
    const user = userEvent.setup()
    montar({ valor: 'voxcpm/mistura_lia', items: tres })
    const lista = await abrir(user)
    expect(within(lista).getAllByRole('option').some(desativada)).toBe(false)
    expect(within(lista).queryAllByTestId('em-uso')).toHaveLength(0)
  })
})

// episodio-editavel · 4.5 · marcador do dono, "usada por <nome>" e alerta de continuidade.
describe('seletor_voz continuidade', () => {
  const tres = [
    { id: 'voxcpm/padrao-adulto_f1', nome: 'Dora' },
    { id: 'voxcpm/padrao-adulto_f2', nome: 'Sara' },
    { id: 'voxcpm/padrao-adulto_m1', nome: 'Alex' },
  ]
  const dono = { chave: 'p-lia', nome: 'Lia' }
  function uso(episodios: number[], vozes_do_audio: string[] = ['voxcpm/padrao-adulto_f1']): UsoVoz[] {
    return [
      { dono: 'p-lia', nome: 'Lia', voz: 'voxcpm/padrao-adulto_f1', episodios_com_audio: episodios, vozes_do_audio },
      { dono: 'p-tomas', nome: 'Tomás', voz: 'voxcpm/padrao-adulto_m1', episodios_com_audio: [], vozes_do_audio: [] },
    ] as UsoVoz[]
  }
  const base = (extra: Props): Props => ({ valor: 'voxcpm/padrao-adulto_f1', items: tres, dono, ...extra })
  const textoAlerta = (n: string) =>
    `Lia já fala com outra voz no episódio ${n}. Trocar muda a voz que o público já conhece. `
    + 'As cenas com áudio ficarão desatualizadas e precisarão ser geradas de novo.'

  it('mostra o marcador do dono e "usada por" na opção de outro dono', async () => {
    const user = userEvent.setup()
    montar(base({ uso: uso([]) }))
    expect(screen.getByTestId('marcador-dono')).toHaveTextContent('Voz de Lia')
    const lista = await abrir(user)
    expect(textos(within(lista).getAllByTestId('usada-por'))).toEqual(['usada por Tomás'])
  })

  it('alerta sem bloqueio: troca de voz com episódios com áudio avisa e ainda emite', async () => {
    const user = userEvent.setup()
    const { rerender, on_change, props } = montar(base({ uso: uso([1]) }))
    expect(screen.queryByTestId('alerta-continuidade')).toBeNull()
    const lista = await abrir(user)
    await user.click(opcao(lista, 'Sara'))
    expect(on_change).toHaveBeenCalledWith('voxcpm/padrao-adulto_f2')
    rerender(<SeletorVoz {...props} valor="voxcpm/padrao-adulto_f2" />)
    expect(screen.getByTestId('alerta-continuidade')).toHaveTextContent(textoAlerta('1'))
  })

  it('o alerta continua depois que a tela salva e recarrega o uso com a voz nova', () => {
    const { rerender, props } = montar(base({ uso: uso([1]) }))
    rerender(<SeletorVoz {...props} valor="voxcpm/padrao-adulto_f2" />)
    const recarregado = uso([1]).map((u) => (u.dono === 'p-lia' ? { ...u, voz: 'voxcpm/padrao-adulto_f2' } : u))
    rerender(<SeletorVoz {...props} valor="voxcpm/padrao-adulto_f2" uso={recarregado} />)
    expect(screen.getByTestId('alerta-continuidade')).toHaveTextContent('no episódio 1')
  })

  it('lista de episódios formatada em pt-BR', () => {
    montar(base({ uso: uso([1, 2, 3]), valor: 'voxcpm/padrao-adulto_f2' }))
    expect(screen.getByTestId('alerta-continuidade')).toHaveTextContent('episódios 1, 2 e 3.')
  })

  it('voz nova sem episódios com áudio: sem alerta', () => {
    montar(base({ uso: uso([]), valor: 'voxcpm/padrao-adulto_f2' }))
    expect(screen.queryByTestId('alerta-continuidade')).toBeNull()
  })

  it('ignorar_episodio desconta o episódio atual', () => {
    montar(base({ uso: uso([1]), valor: 'voxcpm/padrao-adulto_f2', ignorar_episodio: 1 }))
    expect(screen.queryByTestId('alerta-continuidade')).toBeNull()
  })

  it('voz escolhida igual à do áudio: sem alerta, mesmo diferente da voz atual do uso', () => {
    montar(base({ uso: uso([1], ['voxcpm/padrao-adulto_f2']), valor: 'voxcpm/padrao-adulto_f2' }))
    expect(screen.queryByTestId('alerta-continuidade')).toBeNull()
  })

  it('voz diferente da do áudio: alerta, mesmo depois de recarregar o uso com a voz nova', () => {
    const { rerender, props } = montar(base({ uso: uso([1], ['voxcpm/padrao-adulto_f1']) }))
    rerender(<SeletorVoz {...props} valor="voxcpm/padrao-adulto_f2" />)
    const recarregado = uso([1], ['voxcpm/padrao-adulto_f1']).map((u) => (u.dono === 'p-lia' ? { ...u, voz: 'voxcpm/padrao-adulto_f2' } : u))
    rerender(<SeletorVoz {...props} valor="voxcpm/padrao-adulto_f2" uso={recarregado} />)
    expect(screen.getByTestId('alerta-continuidade')).toHaveTextContent('no episódio 1')
  })

  it('sem vozes_do_audio (áudios antigos): usa a voz estabelecida como reserva', () => {
    const { rerender, props } = montar(base({ uso: uso([1], []) }))
    expect(screen.queryByTestId('alerta-continuidade')).toBeNull()
    rerender(<SeletorVoz {...props} valor="voxcpm/padrao-adulto_f2" />)
    expect(screen.getByTestId('alerta-continuidade')).toBeInTheDocument()
  })

  it('id sem prefixo e id qualificado são a mesma voz: sem alerta e sem troca', async () => {
    const user = userEvent.setup()
    const { on_change } = montar(base({ uso: uso([1]), valor: 'padrao-adulto_f1' }))
    expect(screen.queryByTestId('alerta-continuidade')).toBeNull()
    const lista = await abrir(user)
    await user.click(opcao(lista, 'Dora'))
    expect(on_change).not.toHaveBeenCalled()
  })
})

// apagar-serie · 2.4 (D8) · A lixeira saiu do seletor: voz só se apaga pelo "Gerenciar vozes".
describe('seletor_voz: excluir', () => {
  const lista_itens: VozSeletor[] = [
    { id: 'voxcpm/padrao-idoso_m1', nome: 'Vovô sábio', genero: 'masculino', origem: 'design', padrao: true },
    { id: 'voxcpm/abc', nome: 'Minha voz', genero: 'feminino', origem: 'design', padrao: false },
  ]

  it('não há lixeira nas opções, nem com a prop antiga `excluir`', async () => {
    const user = userEvent.setup()
    montar({ items: lista_itens, ...({ excluir: true } as object) })
    const lista = await abrir(user)
    expect(within(lista).queryAllByTestId('excluir-voz')).toHaveLength(0)
    expect(within(lista).queryAllByRole('button', { name: /^Apagar/ })).toHaveLength(0)
  })
})

// vozes-padrao · 4.4 · Seletor só com o VoxCPM2: filtro, ordem, etiquetas e alerta de troca.
describe('seletor_voz: lista', () => {
  const v = (id: string, genero: VozSeletor['genero'], extra: Partial<VozSeletor> = {}): VozSeletor => ({ id, nome: id, genero, ...extra })
  const nomes = (lista: HTMLElement) => textos(within(lista).getAllByTestId('nome-voz'))

  it('Filtro e ordem: a lista do componente segue o cenário da spec', async () => {
    const user = userEvent.setup()
    montar({
      valor: 'voxcpm/padrao-adulto_m1',
      genero: 'feminino',
      items: [
        v('voxcpm/minha_voz', 'feminino', { origem: 'design', padrao: false }),
        v('voxcpm/padrao-adulto_f1', 'feminino', { origem: 'design', padrao: true }),
        v('voxcpm/padrao-crianca_f1', 'feminino', { origem: 'design', padrao: true }),
        v('voxcpm/padrao-adulto_m1', 'masculino', { origem: 'design', padrao: true }),
      ],
    })
    expect(nomes(await abrir(user))).toEqual([
      'voxcpm/padrao-crianca_f1', 'voxcpm/padrao-adulto_f1', 'voxcpm/minha_voz', 'voxcpm/padrao-adulto_m1',
    ])
  })

  it('Filtro por idioma: o idioma do canal escolhe o conjunto', async () => {
    const user = userEvent.setup()
    montar({
      valor: 'voxcpm/padrao-adulto_f1',
      idioma: 'en',
      items: [
        v('voxcpm/padrao-adulto_f1', 'feminino', { padrao: true, idioma: 'pt' }),
        v('voxcpm/padrao-en_adulto_f1', 'feminino', { padrao: true, idioma: 'en' }),
        v('voxcpm/padrao-en_adulto_f2', 'feminino', { padrao: true, idioma: 'en' }),
        v('voxcpm/minha_voz', 'feminino', { origem: 'design', padrao: false, idioma: null }),
      ],
    })
    expect(nomes(await abrir(user))).toEqual([
      'voxcpm/padrao-en_adulto_f1', 'voxcpm/padrao-en_adulto_f2', 'voxcpm/minha_voz', 'voxcpm/padrao-adulto_f1',
    ])
  })

  it('Etiquetas: "Padrão" e "Idoso", "Design" e "Clonada", sem chip de provedor', async () => {
    const user = userEvent.setup()
    montar({
      valor: null,
      items: [
        v('voxcpm/padrao-idoso_m1', 'masculino', { origem: 'design', padrao: true, faixa_etaria: 'idoso', provedor: 'voxcpm' }),
        v('voxcpm/lia', 'feminino', { origem: 'design', padrao: false, provedor: 'voxcpm' }),
        v('voxcpm/eu', 'feminino', { origem: 'clonada', padrao: false, provedor: 'voxcpm' }),
      ],
    })
    const lista = await abrir(user)
    expect(nomes(lista)).toEqual(['voxcpm/padrao-idoso_m1', 'voxcpm/eu', 'voxcpm/lia'])
    expect(textos(within(lista).getAllByTestId('origem-voz'))).toEqual(['Padrão', 'Clonada', 'Design'])
    expect(textos(within(lista).getAllByTestId('faixa-voz'))).toEqual(['Idoso'])
    expect(within(lista).queryAllByTestId('provedor-voz')).toHaveLength(0)
  })

  it('Ouvir uma opção da lista: prévia com o id qualificado, sem mudar a seleção', async () => {
    const user = userEvent.setup()
    const { on_change } = montar({
      valor: 'voxcpm/padrao-adulto_f1',
      items: [v('voxcpm/padrao-adulto_f1', 'feminino', { padrao: true }), v('voxcpm/padrao-idoso_f1', 'feminino', { padrao: true })],
    })
    const lista = await abrir(user)
    const i = nomes(lista).indexOf('voxcpm/padrao-idoso_f1')
    await user.click(within(lista).getAllByTestId('previa-opcao')[i]!)
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1))
    expect(previa_voz).toHaveBeenCalledWith('voxcpm/padrao-idoso_f1')
    expect(on_change).not.toHaveBeenCalled()
  })

  it('o campo mostra a voz escolhida sem os botões da opção', () => {
    function Pai() {
      const [valor, setValor] = useState<string | null>('voxcpm/mistura_lia')
      return <SeletorVoz valor={valor} items={items} label="Voz" on_change={setValor} />
    }
    render(<Pai />)
    const campo = screen.getByRole('combobox', { name: 'Voz' })
    expect(campo).toHaveTextContent('Dora e Sara')
    expect(within(campo).queryByTestId('previa-opcao')).toBeNull()
  })

  it('fumaça: sem title=/data-testid= aparecendo como texto e sem console.error', async () => {
    const user = userEvent.setup()
    const { container } = montar({ valor: 'voxcpm/padrao-adulto_f1', items, dono: { chave: 'p', nome: 'Lia' } })
    await abrir(user)
    const texto = (container.textContent ?? '') + (document.body.textContent ?? '')
    expect(texto).not.toMatch(/title=|data-testid=/)
    expect(console_error).not.toHaveBeenCalled()
  })
})
