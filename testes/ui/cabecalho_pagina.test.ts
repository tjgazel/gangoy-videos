// Tarefa 2.2 · cabeçalho de página padronizado.
import { describe, expect, it } from 'vitest'
import cabecalho_pagina from '../../frontend/src/componentes/base/cabecalho_pagina.vue'
import { montar } from './montar'

describe('cabecalho_pagina', () => {
  it('renderiza h1, subtítulo e o slot de ações', () => {
    const wrapper = montar(cabecalho_pagina, {
      props: { titulo: 'Voz', subtitulo: 'Vozes das cenas' },
      slots: { acoes: '<button data-testid="acao">Gerar</button>' },
    })

    expect(wrapper.get('h1').text()).toBe('Voz')
    expect(wrapper.text()).toContain('Vozes das cenas')
    expect(wrapper.get('[data-testid="acao"]').text()).toBe('Gerar')
  })
})
