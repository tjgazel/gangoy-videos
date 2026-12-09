// resumo-fiel-documento · 4.2 · Aviso de termos sem fonte no card do episódio.
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { criar_vuetify } from '../../frontend/src/vuetify'
import CardEpisodio from '../../frontend/src/componentes/projeto/card_episodio_kanban.vue'

function montar(extra: object = {}) {
  const episodio = {
    numero: 1, titulo: 'Início', resumo: 'r', cenas: 3, duracao_s: 60, estado: 'pronto', momentos: [],
    concluido: false, memoria: null, final: { existe: false, desatualizado: false }, paginas: '1–3', ...extra,
  }
  return mount(CardEpisodio, {
    props: {
      episodio: episodio as never,
      coluna: 'midia' as never,
      progresso: { voz_prontas: 0, voz_total: 3, imagens_prontas: 0, total: 3 },
      gerando: false,
      erro: null,
      destaque: false,
      duracao_s: 60,
    },
    global: { plugins: [criar_vuetify()] },
  })
}

describe('card_episodio_kanban · termos sem fonte', () => {
  it('mostra o aviso com a contagem', () => {
    const w = montar({ termos_sem_fonte: 2 })
    const aviso = w.find('[data-testid="aviso-termos-sem-fonte"]')
    expect(aviso.exists()).toBe(true)
    expect(aviso.text()).toContain('2 termo(s) sem fonte no documento')
  })

  it('sem termos (0 ou ausente) não mostra o aviso', () => {
    expect(montar({ termos_sem_fonte: 0 }).find('[data-testid="aviso-termos-sem-fonte"]').exists()).toBe(false)
    expect(montar().find('[data-testid="aviso-termos-sem-fonte"]').exists()).toBe(false)
  })
})
