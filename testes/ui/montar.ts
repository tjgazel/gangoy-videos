// Helper dos testes de componente: monta um componente com Vuetify, Pinia e
// um router em memória, e espiona console.error/console.warn.
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { vi, type MockInstance } from 'vitest'
import type { Component } from 'vue'
import { criar_vuetify } from '../../frontend/src/vuetify'

export interface OpcoesMontar {
  props?: Record<string, unknown>
  slots?: Record<string, string>
  rotas?: { path: string; component: Component }[]
}

export interface Espioes {
  erro: MockInstance
  aviso: MockInstance
}

// Espiões criados na última chamada de `montar`.
export let espioes: Espioes

export function montar(componente: Component, opcoes: OpcoesMontar = {}): VueWrapper {
  espioes = {
    erro: vi.spyOn(console, 'error').mockImplementation(() => {}),
    aviso: vi.spyOn(console, 'warn').mockImplementation(() => {}),
  }
  const roteador = createRouter({
    history: createMemoryHistory(),
    routes: opcoes.rotas ?? [{ path: '/', component: { template: '<div />' } }],
  })
  return mount(componente, {
    props: opcoes.props,
    slots: opcoes.slots,
    global: { plugins: [criar_vuetify(), createPinia(), roteador] },
  })
}

// Afirma que o texto renderizado não tem lixo de template vazado.
export function sem_lixo(wrapper: VueWrapper): string[] {
  const texto = wrapper.text()
  const problemas: string[] = []
  if (texto.includes(':title=')) problemas.push(':title=')
  if (texto.includes('data-testid=')) problemas.push('data-testid=')
  return problemas
}

// O tsconfig.node não tem a lib DOM: tipo mínimo para consultar o que o
// v-dialog/v-menu teleportam para o body do happy-dom.
export interface ElementoMin {
  textContent: string | null
  value?: string
  click(): void
  querySelector(seletor: string): ElementoMin | null
}

export function corpo_documento(): ElementoMin & { innerHTML: string } {
  const g = globalThis as unknown as { document: { body: ElementoMin & { innerHTML: string } } }
  return g.document.body
}
