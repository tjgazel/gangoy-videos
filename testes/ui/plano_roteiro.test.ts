// resumo-geral-aprovado · 2.2 · componente de revisão e edição do plano da história.
import { describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { criar_vuetify } from '../../frontend/src/vuetify'
import PlanoRoteiro from '../../frontend/src/componentes/projeto/plano_roteiro.vue'

const episodios = [
  { numero: 1, titulo: 'Começo', resumo: 'O herói parte.', cenas: 0, duracao_s: 0, estado: 'pendente', momentos: ['Sai de casa', 'Cruza a ponte'] },
  { numero: 2, titulo: 'Fim', resumo: 'A volta.', cenas: 0, duracao_s: 0, estado: 'pendente', momentos: ['Retorna'] },
]

function montar(extra: Record<string, unknown> = {}) {
  return mount(PlanoRoteiro, {
    props: { enredo: 'Era uma vez.', episodios, com_documento: false, aprovado: false, ...extra } as never,
    global: { plugins: [criar_vuetify()] },
  })
}

async function digitar(wrapper: ReturnType<typeof montar>, seletor: string, valor: string) {
  await wrapper.find(`[data-testid="${seletor}"] ${seletor.startsWith('plano-titulo') ? 'input' : 'textarea'}`).setValue(valor)
}

describe('plano_roteiro', () => {
  it('editar e salvar: emite `salvar` com o enredo e o título novos', async () => {
    const wrapper = montar()
    await digitar(wrapper, 'plano-enredo', 'Outra história.')
    await digitar(wrapper, 'plano-titulo-2', 'Desfecho')
    await wrapper.find('[data-testid="plano-salvar"]').trigger('click')
    await flushPromises()
    const emitido = wrapper.emitted('salvar')![0][0] as { enredo: string; episodios: Array<Record<string, unknown>> }
    expect(emitido.enredo).toBe('Outra história.')
    expect(emitido.episodios).toHaveLength(2)
    expect(emitido.episodios[1]).toMatchObject({ numero: 2, titulo: 'Desfecho', resumo: 'A volta.', momentos: ['Retorna'] })
    wrapper.unmount()
  })

  it('acrescentar e remover: renumera de 1 a N', async () => {
    const wrapper = montar()
    await wrapper.find('[data-testid="plano-acrescentar"]').trigger('click')
    await digitar(wrapper, 'plano-titulo-3', 'Epílogo')
    await digitar(wrapper, 'plano-resumo-3', 'Depois de tudo.')
    await digitar(wrapper, 'plano-momentos-3', 'Cena A\n\n  Cena B  \n')
    await wrapper.find('[data-testid="plano-remover-1"]').trigger('click')
    await wrapper.find('[data-testid="plano-salvar"]').trigger('click')
    const emitido = wrapper.emitted('salvar')![0][0] as { episodios: Array<{ numero: number; titulo: string; momentos: string[] }> }
    expect(emitido.episodios.map((e) => e.numero)).toEqual([1, 2])
    expect(emitido.episodios.map((e) => e.titulo)).toEqual(['Fim', 'Epílogo'])
    expect(emitido.episodios[1].momentos).toEqual(['Cena A', 'Cena B'])
    wrapper.unmount()
  })

  it('indicador de edições não salvas', async () => {
    const wrapper = montar()
    expect((wrapper.vm as unknown as { tem_alteracoes: boolean }).tem_alteracoes).toBe(false)
    expect(wrapper.text()).not.toContain('Edições não salvas')
    await digitar(wrapper, 'plano-titulo-1', 'Novo')
    expect((wrapper.vm as unknown as { tem_alteracoes: boolean }).tem_alteracoes).toBe(true)
    expect(wrapper.text()).toContain('Edições não salvas')
    expect(wrapper.emitted('update:alterado')!.at(-1)).toEqual([true])
    wrapper.unmount()
  })

  it('com documento: sem acrescentar, remover nem momentos; `salvar` sem momentos', async () => {
    const wrapper = montar({ com_documento: true })
    expect(wrapper.text()).not.toContain('Acrescentar episódio')
    expect(wrapper.text()).not.toContain('Remover')
    expect(wrapper.find('[data-testid="plano-momentos-1"]').exists()).toBe(false)
    await digitar(wrapper, 'plano-titulo-1', 'Novo')
    await wrapper.find('[data-testid="plano-salvar"]').trigger('click')
    const emitido = wrapper.emitted('salvar')![0][0] as { episodios: Array<Record<string, unknown>> }
    expect(emitido.episodios[0]).not.toHaveProperty('momentos')
    expect(emitido.episodios[0].titulo).toBe('Novo')
    wrapper.unmount()
  })

  it('Acrescentar depois da aprovação: só os episódios sem cenas têm Remover', () => {
    const eps = [
      { ...episodios[0], cenas: 4, estado: 'pronto' },
      { ...episodios[1], numero: 2 },
      { ...episodios[1], numero: 3, titulo: 'Extra' },
    ]
    const wrapper = montar({ aprovado: true, episodios: eps })
    expect(wrapper.find('[data-testid="plano-remover-1"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="plano-remover-2"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="plano-remover-3"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Acrescentar episódio')
    expect(wrapper.find('[data-testid="plano-momentos-1"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
