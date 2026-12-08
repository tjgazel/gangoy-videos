// projetos-e-cast · 5.3 · etapa Personagens editável: um card por personagem, "Adicionar" cria pelo
// nome (chip "Você") e a lista vazia mostra o estado vazio com "Adicionar".
import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

const api = vi.hoisted(() => {
  class ErroApi extends Error {}
  return {
    ErroApi,
    listar_personagens: vi.fn(),
    obter_pipeline: vi.fn(async () => ({ etapas: [] })),
    listar_vozes: vi.fn(async () => []),
    criar_personagem: vi.fn(),
    atualizar_personagem: vi.fn(),
  }
})
vi.mock('../../frontend/src/api', () => api)

import EtapaPersonagens from '../../frontend/src/telas/projeto/etapa_personagens.vue'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'

function pers(id: string, nome: string, origem: 'modelo' | 'usuario') {
  return {
    id, projeto_id: 'p1', nome, descricao_visual: `Visual de ${nome}`, seed: 's', voz: null,
    genero: null, tipo: 'personagem' as const, faixa_etaria: null, origem, criado_em: 1,
  }
}

async function montar_etapa(lista: ReturnType<typeof pers>[]) {
  api.listar_personagens.mockResolvedValue(lista)
  const w = montar(EtapaPersonagens)
  const store = useProjetoAtualStore()
  store.id = 'p1'
  store.personagens = lista
  await flushPromises()
  return { w, store }
}

describe('etapa_personagens', () => {
  it('ao abrir, recarrega os personagens do servidor (a store pode estar velha após um enredo)', async () => {
    const velho = pers('a', 'Lia', 'usuario')
    const novo = { ...velho, descricao_visual: 'Capa de chuva amarela' }
    api.listar_personagens.mockResolvedValue([novo])
    const w = montar(EtapaPersonagens)
    const store = useProjetoAtualStore()
    store.personagens = [velho]
    store.id = 'p1'
    await flushPromises()
    expect(api.listar_personagens).toHaveBeenCalledWith('p1')
    expect((w.get('[data-testid="personagem-descricao"] textarea').element as unknown as { value: string }).value).toBe(
      'Capa de chuva amarela',
    )
  })

  it('renderiza um card_personagem por personagem', async () => {
    const { w } = await montar_etapa([pers('a', 'Ana', 'modelo'), pers('b', 'Bia', 'usuario')])
    expect(w.findAll('[data-testid="card-personagem"]')).toHaveLength(2)
  })

  it('Adicionar, nome Caio e Confirmar cria o personagem e o card aparece com o chip Você', async () => {
    const { w } = await montar_etapa([pers('a', 'Ana', 'modelo')])
    api.criar_personagem.mockResolvedValue(pers('c', 'Caio', 'usuario'))
    api.listar_personagens.mockResolvedValue([pers('a', 'Ana', 'modelo'), pers('c', 'Caio', 'usuario')])

    await w.get('[data-testid="personagem-adicionar"]').trigger('click')
    await w.get('[data-testid="novo-personagem-nome"] input').setValue('Caio')
    await w.get('[data-testid="novo-personagem-confirmar"]').trigger('click')
    await flushPromises()

    expect(api.criar_personagem).toHaveBeenCalledWith('p1', { nome: 'Caio' })
    const cards = w.findAll('[data-testid="card-personagem"]')
    expect(cards).toHaveLength(2)
    expect(cards[1].get('[data-testid="personagem-origem"]').text()).toBe('Você')
  })

  it('a lista vazia mostra o estado vazio com o botão Adicionar', async () => {
    const { w } = await montar_etapa([])
    expect(w.find('[data-testid="card-personagem"]').exists()).toBe(false)
    expect(w.text()).toContain('Nenhum personagem')
    expect(w.find('[data-testid="personagem-adicionar"]').exists()).toBe(true)
  })
})

describe('Objetos e cenários na etapa', () => {
  const leo = pers('l', 'Léo', 'modelo')
  const ovo = { ...pers('o', 'Ovo', 'modelo'), tipo: 'objeto' as const }
  const cabana = { ...pers('c', 'Cabana', 'modelo'), tipo: 'cenario' as const }

  it('cada ficha aparece na seção do seu tipo; o card do objeto não mostra gênero nem voz', async () => {
    const { w } = await montar_etapa([leo, ovo, cabana] as never)
    const sec = (t: string) => w.get(`[data-testid="secao-${t}"]`)
    expect(sec('personagens').text()).toContain('Personagens')
    expect(sec('personagens').text()).toContain('Léo')
    expect(sec('personagens').text()).not.toContain('Ovo')
    expect(sec('objetos').text()).toContain('Objetos')
    expect(sec('objetos').text()).toContain('Ovo')
    expect(sec('cenarios').text()).toContain('Cenários')
    expect(sec('cenarios').text()).toContain('Cabana')
    const card_ovo = sec('objetos').get('[data-testid="card-personagem"]')
    expect(card_ovo.find('[data-testid="personagem-genero"]').exists()).toBe(false)
    expect(card_ovo.find('[data-testid="personagem-voz"]').exists()).toBe(false)
    expect(sec('personagens').find('[data-testid="personagem-genero"]').exists()).toBe(true)
  })

  it('Adicionar na seção Objetos cria com tipo objeto', async () => {
    const { w } = await montar_etapa([leo] as never)
    expect(w.get('[data-testid="secao-objetos"]').text()).toContain('Nenhum objeto ainda.')
    expect(w.get('[data-testid="secao-cenarios"]').text()).toContain('Nenhum cenário ainda.')
    api.criar_personagem.mockResolvedValue(ovo)
    api.listar_personagens.mockResolvedValue([leo, ovo])
    await w.get('[data-testid="objeto-adicionar"]').trigger('click')
    await w.get('[data-testid="novo-personagem-nome"] input').setValue('Ovo')
    expect(w.find('[data-testid="novo-personagem-genero"]').exists()).toBe(false)
    await w.get('[data-testid="novo-personagem-confirmar"]').trigger('click')
    await flushPromises()
    expect(api.criar_personagem).toHaveBeenCalledWith('p1', { nome: 'Ovo', tipo: 'objeto' })
    expect(w.get('[data-testid="secao-objetos"]').findAll('[data-testid="card-personagem"]')).toHaveLength(1)
  })

  it('um objeto fica em fichas e não em personagens', async () => {
    const { store } = await montar_etapa([leo, ovo, cabana] as never)
    expect(store.fichas).toHaveLength(3)
    expect(store.personagens.map((p) => p.id)).toEqual(['l'])
  })
})
