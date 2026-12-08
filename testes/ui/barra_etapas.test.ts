// Tarefa 2.2 (projetos-e-cast) · barra_etapas: 6 pontos com cor, ícone e aria-label por estado.
import { describe, expect, it } from 'vitest'
import type { Etapa } from '@compartilhado/contratos'
import barra_etapas from '../../frontend/src/componentes/base/barra_etapas.vue'
import { montar } from './montar'

const etapas: Etapa[] = [
  { id: 'roteiro', estado: 'pronta', feitas: 1, total: 1 },
  { id: 'personagens', estado: 'pronta', feitas: 2, total: 2 },
  { id: 'cenas', estado: 'andamento', feitas: 1, total: 4 },
  { id: 'voz', estado: 'pendente', feitas: 0, total: 4 },
  { id: 'render', estado: 'erro', feitas: 0, total: 4 },
  { id: 'montagem', estado: 'bloqueada', feitas: 0, total: 1 },
]

describe('barra_etapas', () => {
  it('mostra 6 pontos na ordem, com aria-label "<Etapa>: <estado>"', () => {
    const wrapper = montar(barra_etapas, { props: { etapas } })
    const pontos = wrapper.findAll('[data-testid="ponto-etapa"]')

    expect(pontos).toHaveLength(6)
    expect(pontos.map((p) => p.attributes('aria-label'))).toEqual([
      'Roteiro: pronta',
      'Personagens: pronta',
      'Cenas: em andamento',
      'Voz: pendente',
      'Render: erro',
      'Montagem: bloqueada',
    ])
  })

  it('sem etapas mostra 6 pontos neutros', () => {
    const wrapper = montar(barra_etapas, { props: {} })
    const pontos = wrapper.findAll('[data-testid="ponto-etapa"]')

    expect(pontos).toHaveLength(6)
    expect(pontos[0].attributes('aria-label')).toBe('Roteiro: sem informação')
    expect(pontos[5].attributes('aria-label')).toBe('Montagem: sem informação')
  })
})
