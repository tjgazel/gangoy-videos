// Kanban de episódios · colunas pelo estado, Planejado recolhido, destaque, erro no card.
import { describe, expect, it } from 'vitest'
import KanbanEpisodios from '../../frontend/src/componentes/projeto/kanban_episodios.vue'
import { montar } from './montar'

function ep(numero: number, extra: Record<string, unknown> = {}) {
  return {
    numero, titulo: `Episódio ${numero}`, resumo: '', cenas: 0, duracao_s: 0, estado: 'pendente',
    momentos: [], concluido: false, memoria: null, final: { existe: false, desatualizado: false }, ...extra,
  }
}
const cena = (episodio: number, ordem: number) =>
  ({ ordem, episodio, descricao: 'x', texto_fala: 'fala', duracao_s: 4 })

function props(extra: Record<string, unknown> = {}) {
  return {
    episodios: [], cenas: [], estado_render: null, estado_voz: null,
    jobs_ativos: [], erros: {}, proximo: null, ...extra,
  }
}

describe('kanban_episodios', () => {
  it('Erro no card: mostra "Erro" com a mensagem e clicar emite abrir com 1', async () => {
    const w = montar(KanbanEpisodios, { props: props({ episodios: [ep(1)], erros: { 1: 'falhou o TTS' } }) })
    const card = w.get('[data-testid="card-episodio-1"]')
    expect(card.text()).toContain('Erro')
    expect(card.text()).toContain('falhou o TTS')
    await card.trigger('click')
    expect(w.emitted('abrir')?.[0]).toEqual([1])
  })

  it('Planejado recolhido: 46 sem cenas → 5 cards e "+41"; clicar mostra 46', async () => {
    const eps = Array.from({ length: 46 }, (_, i) => ep(i + 1))
    const w = montar(KanbanEpisodios, { props: props({ episodios: eps }) })
    const col = () => w.get('[data-testid="coluna-planejado"]')
    expect(col().findAll('[data-testid^="card-episodio-"]')).toHaveLength(5)
    expect(w.get('[data-testid="planejado-mais"]').text()).toContain('+41')
    await w.get('[data-testid="planejado-mais"]').trigger('click')
    expect(col().findAll('[data-testid^="card-episodio-"]')).toHaveLength(46)
  })

  it('coluna pelo estado: ep 1 com cenas e sem imagem fica em Mídia', () => {
    const w = montar(KanbanEpisodios, {
      props: props({ episodios: [ep(1, { cenas: 2 })], cenas: [cena(1, 1), cena(1, 2)] }),
    })
    expect(w.get('[data-testid="coluna-midia"]').find('[data-testid="card-episodio-1"]').exists()).toBe(true)
    expect(w.get('[data-testid="card-episodio-1"]').text()).toContain('voz 0/2 · imagem 0/2')
  })

  it('destaque no próximo', () => {
    const w = montar(KanbanEpisodios, { props: props({ episodios: [ep(1), ep(2)], proximo: 2 }) })
    expect(w.get('[data-testid="card-episodio-2"]').classes()).toContain('card-ep--destaque')
    expect(w.get('[data-testid="card-episodio-1"]').classes()).not.toContain('card-ep--destaque')
  })

  it('totais das colunas', () => {
    const w = montar(KanbanEpisodios, {
      props: props({ episodios: [ep(1), ep(2), ep(3, { concluido: true })] }),
    })
    expect(w.get('[data-testid="coluna-planejado"]').text()).toContain('Planejado')
    expect(w.get('[data-testid="coluna-planejado"]').text()).toContain('2')
    expect(w.get('[data-testid="coluna-concluido"]').text()).toContain('1')
    expect(w.findAll('[data-testid^="coluna-"]')).toHaveLength(6)
  })
})
