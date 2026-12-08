// Tarefa 7.2 · etapas de personagens e cenas leem o projeto_atual (só leitura).
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { criar_vuetify } from '../../frontend/src/vuetify'
import EtapaPersonagens from '../../frontend/src/telas/projeto/etapa_personagens.vue'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'

function montar_com(componente: object, dados: { cenas?: unknown[]; personagens?: unknown[] }) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useProjetoAtualStore()
  store.cenas = (dados.cenas ?? []) as never
  store.personagens = (dados.personagens ?? []) as never
  store.fichas = (dados.personagens ?? []) as never
  return mount(componente, { global: { plugins: [criar_vuetify(), pinia] } })
}

describe('etapa_personagens', () => {
  it('mostra nome e visual', () => {
    const w = montar_com(EtapaPersonagens, {
      personagens: [{ id: 'x', nome: 'Ana', descricao_visual: 'cabelo ruivo' }],
    })
    expect(w.text()).toContain('Ana')
    // a descrição agora é um campo editável (5.3): o valor vem no textarea, não no texto
    expect((w.get('[data-testid="personagem-descricao"] textarea').element as unknown as { value: string }).value).toBe('cabelo ruivo')
    w.unmount()
  })

  it('sem personagens mostra estado vazio', () => {
    const w = montar_com(EtapaPersonagens, {})
    expect(w.find('[data-testid="estado-tela"]').exists()).toBe(true)
    w.unmount()
  })
})
