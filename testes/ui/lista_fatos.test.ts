// resumo-fiel-documento · 4.1 · Lista de fatos do documento: estimativa, marcar, mover, juntar,
// fato travado e troca de nível.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import type { FatoDocumento, RespostaFatos } from '../../frontend/src/api'

const api = vi.hoisted(() => ({
  listar_fatos: vi.fn(),
  salvar_fatos: vi.fn(),
  juntar_fatos: vi.fn(),
  extrair_fatos: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => {
  class ErroApi extends Error {
    status?: number
    sugestao?: string
  }
  return { ...api, ErroApi }
})

import ListaFatos from '../../frontend/src/componentes/projeto/lista_fatos.vue'

function fato(n: number, extra: Partial<FatoDocumento> = {}): FatoDocumento {
  return {
    id: `f${n}`,
    ordem: n,
    texto: `Fato número ${n}`,
    pagina: n,
    importancia: 'essencial',
    personagens: [],
    selecionado: true,
    episodio: null,
    travado: false,
    ...extra,
  }
}

function resposta(fatos: FatoDocumento[]): RespostaFatos {
  return {
    nivel: 'equilibrado',
    fatos,
    estimativa: { fatos: 30, minutos: 12.5, episodios: 3, fatos_por_episodio: 10 },
  }
}

describe('lista_fatos', () => {
  beforeEach(() => {
    api.listar_fatos.mockResolvedValue(resposta([fato(1), fato(2), fato(3)]))
    api.salvar_fatos.mockImplementation(async () => resposta([fato(1), fato(2), fato(3)]))
    api.juntar_fatos.mockImplementation(async () => resposta([fato(1), fato(3)]))
  })
  afterEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('carrega e mostra a estimativa em pt-BR', async () => {
    const wrapper = montar(ListaFatos, { props: { projetoId: 'p1' } })
    await flushPromises()
    expect(api.listar_fatos).toHaveBeenCalledWith('p1')
    expect(wrapper.find('[data-testid="estimativa-fatos"]').text()).toContain('30 fatos ≈ 3 episódios (12,5 min)')
    expect(wrapper.findAll('[data-testid="fato"]')).toHaveLength(3)
    expect(wrapper.text()).toContain('p. 2')
  })

  it('desmarcar envia a lista inteira com selecionado falso e emite alterado', async () => {
    const wrapper = montar(ListaFatos, { props: { projetoId: 'p1' } })
    await flushPromises()
    await wrapper.findAll('[data-testid="marcar-fato"] input')[1].setValue(false)
    await flushPromises()
    expect(api.salvar_fatos).toHaveBeenCalledWith('p1', [
      { id: 'f1', selecionado: true },
      { id: 'f2', selecionado: false },
      { id: 'f3', selecionado: true },
    ])
    expect(wrapper.emitted('alterado')).toHaveLength(1)
  })

  it('descer o primeiro fato troca a ordem enviada', async () => {
    const wrapper = montar(ListaFatos, { props: { projetoId: 'p1' } })
    await flushPromises()
    await wrapper.findAll('[data-testid="descer-fato"]')[0].trigger('click')
    await flushPromises()
    expect(api.salvar_fatos).toHaveBeenCalledWith('p1', [
      { id: 'f2', selecionado: true },
      { id: 'f1', selecionado: true },
      { id: 'f3', selecionado: true },
    ])
  })

  it('juntar chama juntar_fatos com o fato e o próximo', async () => {
    const wrapper = montar(ListaFatos, { props: { projetoId: 'p1' } })
    await flushPromises()
    await wrapper.findAll('[data-testid="juntar-fato"]')[0].trigger('click')
    await flushPromises()
    expect(api.juntar_fatos).toHaveBeenCalledWith('p1', 'f1', 'f2')
    expect(wrapper.findAll('[data-testid="fato"]')).toHaveLength(2)
    expect(wrapper.emitted('alterado')).toHaveLength(1)
  })

  it('fato travado não tem setas nem juntar e mostra o episódio', async () => {
    api.listar_fatos.mockResolvedValue(resposta([fato(1, { travado: true, episodio: 1 }), fato(2)]))
    const wrapper = montar(ListaFatos, { props: { projetoId: 'p1' } })
    await flushPromises()
    const [primeiro, segundo] = wrapper.findAll('[data-testid="fato"]')
    expect(primeiro.find('[data-testid="subir-fato"]').exists()).toBe(false)
    expect(primeiro.find('[data-testid="descer-fato"]').exists()).toBe(false)
    expect(primeiro.find('[data-testid="juntar-fato"]').exists()).toBe(false)
    expect(primeiro.find('[data-testid="marcar-fato"] input').attributes('disabled')).toBeDefined()
    expect(primeiro.find('[data-testid="fato-travado"]').text()).toContain('no episódio 1')
    // O último não tem próximo: sem juntar.
    expect(segundo.find('[data-testid="juntar-fato"]').exists()).toBe(false)
  })

  it('mostra o erro da API', async () => {
    api.salvar_fatos.mockRejectedValue(new Error('Falhou ao salvar.'))
    const wrapper = montar(ListaFatos, { props: { projetoId: 'p1' } })
    await flushPromises()
    await wrapper.findAll('[data-testid="descer-fato"]')[0].trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="erro-fatos"]').text()).toContain('Falhou ao salvar.')
  })

  it('trocar o nível emite nivel com o novo valor', async () => {
    const wrapper = montar(ListaFatos, { props: { projetoId: 'p1' } })
    await flushPromises()
    await wrapper.find('[data-testid="nivel-fatos"] [data-valor="detalhado"]').trigger('click')
    expect(wrapper.emitted('nivel')?.[0]).toEqual(['detalhado'])
  })
})
