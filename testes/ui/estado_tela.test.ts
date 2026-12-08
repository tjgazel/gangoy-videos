// Tarefa 2.2 · estados de carregamento, vazio e erro padronizados.
import { describe, expect, it } from 'vitest'
import estado_tela from '../../frontend/src/componentes/base/estado_tela.vue'
import { montar } from './montar'

describe('estado_tela', () => {
  it('estado de erro emite tentar', async () => {
    const wrapper = montar(estado_tela, {
      props: { estado: 'erro', mensagem: 'Falhou ao carregar', sugestao: 'Verifique o servidor' },
    })

    expect(wrapper.text()).toContain('Falhou ao carregar')
    expect(wrapper.text()).toContain('Verifique o servidor')
    const botao = wrapper.findAll('button').find((b) => b.text().includes('Tentar de novo'))
    expect(botao).toBeDefined()
    await botao!.trigger('click')
    expect(wrapper.emitted('tentar')).toHaveLength(1)
  })

  it('estado carregando tem aria-label Carregando', () => {
    const wrapper = montar(estado_tela, { props: { estado: 'carregando' } })

    expect(wrapper.find('[aria-label="Carregando"]').exists()).toBe(true)
  })

  it('estado vazio mostra o texto e o slot acao_vazio', () => {
    const wrapper = montar(estado_tela, {
      props: { estado: 'vazio', texto_vazio: 'Nada por aqui' },
      slots: { acao_vazio: '<button data-testid="criar">Criar</button>' },
    })

    expect(wrapper.text()).toContain('Nada por aqui')
    expect(wrapper.find('[data-testid="criar"]').exists()).toBe(true)
  })
})
