// projetos-e-cast · 5.2 · card_personagem editável: avatar, chip de origem, salvar só o que mudou,
// vozes do gênero primeiro e erro da API no próprio card.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import SeletorVoz from '../../frontend/src/componentes/voz/seletor_voz.vue'
import CardPersonagem from '../../frontend/src/componentes/projeto/card_personagem.vue'
import { montar } from './montar'

const { previa_voz, traduzir_campo } = vi.hoisted(() => ({ previa_voz: vi.fn(), traduzir_campo: vi.fn() }))
vi.mock('../../frontend/src/api', async (original) => ({
  ...(await original<object>()),
  previa_voz,
  traduzir_campo,
}))

const personagem = {
  id: 'p1',
  projeto_id: 'proj',
  nome: 'Ana',
  descricao_visual: 'Cabelo ruivo',
  descricao_visual_en: 'Red hair',
  seed: '123',
  voz: null,
  genero: 'feminino' as const,
  origem: 'modelo' as const,
  criado_em: 1,
}
// Contexto do desktop: o menu do seletor é montado no body.
interface ElementoLista { textContent: string | null }
const doc = (globalThis as unknown as { document: { body: unknown; querySelectorAll(s: string): ArrayLike<ElementoLista> } }).document

const vozes = [
  { id: 'pm_alex', nome: 'Alex', genero: 'masculino' as const },
  { id: 'voxcpm/padrao-adulto_f1', nome: 'Dora', genero: 'feminino' as const },
  { id: 'pm_santa', nome: 'Santa', genero: 'masculino' as const },
  { id: 'pf_ines', nome: 'Inês', genero: 'feminino' as const },
]

function montar_card(extra: Record<string, unknown> = {}) {
  const salvar = vi.fn().mockResolvedValue(undefined)
  const w = montar(CardPersonagem, { props: { personagem, vozes, salvar, ...extra } })
  return { w, salvar }
}

describe('card_personagem', () => {
  it('o avatar mostra a inicial do nome', () => {
    const { w } = montar_card()
    expect(w.get('[data-testid="personagem-avatar"]').text()).toBe('A')
  })

  it('o chip mostra "Modelo" para origem modelo e "Você" para usuario', () => {
    expect(montar_card().w.get('[data-testid="personagem-origem"]').text()).toBe('Modelo')
    const { w } = montar_card({ personagem: { ...personagem, origem: 'usuario' } })
    expect(w.get('[data-testid="personagem-origem"]').text()).toBe('Você')
  })

  it('mudar só a descrição e clicar em "Salvar" envia só descricao_visual', async () => {
    const { w, salvar } = montar_card()
    expect(w.get('[data-testid="personagem-salvar"]').attributes('disabled')).toBeDefined()
    await w.get('[data-testid="personagem-p1-visual-pt"] textarea').setValue('Cabelo azul')
    await w.get('[data-testid="personagem-salvar"]').trigger('click')
    expect(salvar).toHaveBeenCalledTimes(1)
    expect(salvar).toHaveBeenCalledWith({ descricao_visual: 'Cabelo azul' })
  })

  it('a ficha é um par "Ficha": salvar envia os dois lados e traduzir chama a API', async () => {
    traduzir_campo.mockResolvedValue({ jobs: [] })
    const { w, salvar } = montar_card()
    expect(w.text()).toContain('Ficha · Português')
    await w.get('[data-testid="personagem-p1-visual-pt"] textarea').setValue('Cabelo azul')
    await w.get('[data-testid="personagem-p1-visual-en"] textarea').setValue('Blue hair')
    expect(w.get('[data-testid="personagem-p1-visual-pt-en"]').attributes('disabled')).toBeDefined()
    await w.get('[data-testid="personagem-salvar"]').trigger('click')
    expect(salvar).toHaveBeenCalledWith({ descricao_visual: 'Cabelo azul', descricao_visual_en: 'Blue hair' })
    await w.setProps({ personagem: { ...personagem, descricao_visual: 'Cabelo azul', descricao_visual_en: 'Blue hair' } })
    await w.get('[data-testid="personagem-p1-visual-pt-en"]').trigger('click')
    expect(traduzir_campo).toHaveBeenCalledWith('proj', { alvo: 'personagem', chave: 'p1', campo: 'visual', direcao: 'pt_en' })
  })

  it('o seletor mostra só as vozes do gênero do personagem', () => {
    const { w } = montar_card()
    const ids = (w.vm as unknown as { vozes_ordenadas: { id: string }[] }).vozes_ordenadas.map((v) => v.id)
    expect(ids).toEqual(['voxcpm/padrao-adulto_f1', 'pf_ines'])
  })

  it('vozes pt-BR vêm antes das de outros idiomas, só do gênero do personagem', () => {
    const vozes = [
      { id: 'af_bella', nome: 'Af Bella', genero: 'feminino' as const },
      { id: 'am_adam', nome: 'Am Adam', genero: 'masculino' as const },
      { id: 'pm_alex', nome: 'Pm Alex', genero: 'masculino' as const },
      { id: 'voxcpm/padrao-adulto_f1', nome: 'Pf Dora', genero: 'feminino' as const },
    ]
    const { w } = montar_card({ vozes })
    const ids = (w.vm as unknown as { vozes_ordenadas: { id: string }[] }).vozes_ordenadas.map((v) => v.id)
    expect(ids).toEqual(['voxcpm/padrao-adulto_f1', 'af_bella'])
  })

  it('genero_trocado_no_card: a lista segue o gênero escolhido, antes de salvar', async () => {
    const { w } = montar_card()
    const vm = w.vm as unknown as { vozes_ordenadas: { id: string }[]; genero: string | null }
    vm.genero = 'masculino'
    await w.vm.$nextTick()
    expect(vm.vozes_ordenadas.map((v) => v.id)).toEqual(['pm_alex', 'pm_santa'])
  })

  it('um erro da API (409) aparece no card e o campo volta ao valor salvo', async () => {
    const salvar = vi.fn().mockRejectedValue(new Error('Já existe um personagem chamado "Bia".'))
    const { w } = montar_card({ salvar })
    await w.get('[data-testid="personagem-nome"] input').setValue('Bia')
    await w.get('[data-testid="personagem-salvar"]').trigger('click')
    await vi.waitFor(() => expect(w.find('[data-testid="personagem-erro"]').exists()).toBe(true))
    expect(w.get('[data-testid="personagem-erro"]').text()).toContain('Já existe um personagem')
    expect((w.get('[data-testid="personagem-nome"] input').element as unknown as { value: string }).value).toBe('Ana')
  })

  it('renderiza o seletor_voz e ouvir a prévia não marca o card como alterado', async () => {
    previa_voz.mockReset().mockResolvedValue(new Blob(['x']))
    vi.stubGlobal('Audio', class { src = ''; play = async () => {}; pause() {} })
    URL.createObjectURL = vi.fn(() => 'blob:falso')
    const { w } = montar_card({ personagem: { ...personagem, voz: 'voxcpm/padrao-adulto_f1' } })
    expect(w.findComponent(SeletorVoz).exists()).toBe(true)
    await w.get('[data-testid="ouvir-voz"]').trigger('click')
    await flushPromises()
    expect(previa_voz).toHaveBeenCalledWith('voxcpm/padrao-adulto_f1')
    expect(w.get('[data-testid="personagem-salvar"]').attributes('disabled')).toBeDefined()
  })

  it('Faixa etária e vozes infantis: marcar "Criança" envia faixa_etaria e o seletor lista as masculinas, padrão na ordem da lista', async () => {
    const leo = { ...personagem, id: 'p2', nome: 'Léo', genero: 'masculino' as const, tipo: 'personagem' as const, faixa_etaria: null }
    const banco = [
      { id: 'voxcpm/padrao-adulto_m1', nome: 'Alex', genero: 'masculino' as const, faixa_etaria: 'adulto' as const },
      { id: 'voxcpm/padrao-crianca_m2', nome: 'Kid', genero: 'masculino' as const, faixa_etaria: 'crianca' as const },
      { id: 'voxcpm/padrao-adulto_f1', nome: 'Dora', genero: 'feminino' as const, faixa_etaria: 'adulto' as const },
      { id: 'voxcpm/padrao-crianca_m1', nome: 'Mini', genero: 'masculino' as const, faixa_etaria: 'crianca' as const },
    ]
    const salvar = vi.fn().mockResolvedValue(undefined)
    const w = montar(CardPersonagem, { props: { personagem: leo, vozes: banco, salvar }, attachTo: doc.body } as never)
    const sel = w.get('[data-testid="personagem-faixa"]')
    expect(sel.text()).toContain('Adulto')
    const vm = w.vm as unknown as { faixa: string | null }
    vm.faixa = 'crianca'
    await w.vm.$nextTick()
    await w.get('[data-testid="personagem-salvar"]').trigger('click')
    expect(salvar).toHaveBeenCalledWith({ faixa_etaria: 'crianca' })
    await w.get('[data-testid="personagem-voz"] .v-field').trigger('mousedown')
    await flushPromises()
    const titulos = Array.from(doc.querySelectorAll('.v-list-item-title')).map((c) => c.textContent?.trim())
    expect(titulos).toEqual(['Mini', 'Kid', 'Alex'])
    const chips = Array.from(doc.querySelectorAll('[data-testid="faixa-voz"]')).map((c) => c.textContent?.trim())
    expect(chips).toEqual(['Criança', 'Criança', 'Adulto'])
    w.unmount()
  })

  it('objeto não mostra a faixa etária', () => {
    const { w } = montar_card({ personagem: { ...personagem, tipo: 'objeto' } })
    expect(w.find('[data-testid="personagem-faixa"]').exists()).toBe(false)
  })
})
