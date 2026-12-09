// Tarefa 4.2 (projetos-e-cast) · passo Ideia do wizard: título, lore e sementes.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { VCombobox } from 'vuetify/components'
const api = vi.hoisted(() => ({ analisar_documento: vi.fn() }))
vi.mock('../../frontend/src/api', () => api)

import PassoIdeia from '../../frontend/src/componentes/projeto/passo_ideia.vue'
import { montar } from './montar'

type Ideia = { titulo: string; lore: string; sementes: string[] }

function abrir(valor: Partial<Ideia> = {}) {
  const modelValue: Ideia = { titulo: '', lore: '', sementes: [], ...valor }
  return montar(PassoIdeia, { props: { modelValue } })
}

function ultimo_valido(wrapper: ReturnType<typeof abrir>): boolean | undefined {
  const lista = wrapper.emitted('valido') as boolean[][] | undefined
  return lista?.[lista.length - 1]?.[0]
}

describe('passo_ideia', () => {
  it('valido é false com título de 1 caractere e true com 2', async () => {
    const wrapper = abrir({ titulo: 'A' })
    expect(ultimo_valido(wrapper)).toBe(false)
    await wrapper.setProps({ modelValue: { titulo: 'Ab', lore: '', sementes: [] } })
    expect(ultimo_valido(wrapper)).toBe(true)
  })

  it('espaços nas pontas não contam para o título', () => {
    expect(ultimo_valido(abrir({ titulo: ' A ' }))).toBe(false)
  })

  it('a lore é um textarea com contador', () => {
    const wrapper = abrir({ lore: 'Era uma vez' })
    expect(wrapper.find('textarea').exists()).toBe(true)
    const campo = wrapper.find('[data-testid="campo-lore"]')
    expect(campo.find('textarea').exists()).toBe(true)
    expect(campo.find('.v-counter').text()).toContain('11 / 2000')
  })

  it('título vazio sem interação não mostra erro (só depois de sair do campo)', async () => {
    const wrapper = abrir({ titulo: '' })
    expect(wrapper.text()).not.toContain('pelo menos 2 caracteres')
    await wrapper.find('[data-testid="campo-titulo"] input').trigger('blur')
    expect(wrapper.text()).toContain('pelo menos 2 caracteres')
  })

  it('mostra erro inline quando o título é curto', () => {
    const wrapper = abrir({ titulo: 'A' })
    expect(wrapper.text()).toContain('pelo menos 2 caracteres')
  })

  it('adicionar "Ana" duas vezes deixa uma só semente', async () => {
    const wrapper = abrir()
    const combo = wrapper.findComponent(VCombobox)
    combo.vm.$emit('update:modelValue', ['Ana'])
    combo.vm.$emit('update:modelValue', ['Ana', ' ana ', 'Ana'])
    const lista = wrapper.emitted('update:modelValue') as Ideia[][]
    expect(lista[lista.length - 1][0].sementes).toEqual(['Ana'])
  })

  describe('documento por páginas', () => {
    type Completa = Ideia & { documento: File | null; pagina_inicio: string; pagina_fim: string; modo_documento: string; nivel_resumo: string }
    const base: Completa = { titulo: 'Lenda', lore: '', sementes: [], documento: null, pagina_inicio: '', pagina_fim: '', modo_documento: 'resumo', nivel_resumo: 'equilibrado' }
    const rotulos = Array.from({ length: 60 }, (_, i) => String(i + 1))
    const analise = {
      nome: 'livro.pdf',
      paginas: 60,
      numeracao: 'rotulos' as const,
      rotulos,
      inicios: rotulos.map((r) => `Começo da página ${r}`),
      tamanhos: rotulos.map((_, i) => 1000 + i),
    }

    // Reenvia o v-model ao componente, como faz o pai.
    function abrir_doc(valor: Partial<Completa>, extra: Record<string, unknown> = {}) {
      const wrapper = montar(PassoIdeia, { props: { modelValue: { ...base, ...valor }, ...extra } })
      wrapper.setProps({
        'onUpdate:modelValue': (v: Completa) => wrapper.setProps({ modelValue: v }),
      })
      return wrapper
    }
    const pdf = () => new File(['%PDF'], 'livro.pdf', { type: 'application/pdf' })

    beforeEach(() => {
      api.analisar_documento.mockReset()
      api.analisar_documento.mockResolvedValue(analise)
    })

    it('Modo do documento: Resumo fiel marcado com nível; Integral esconde o nível', async () => {
      const wrapper = abrir_doc({ documento: new File(['# x'], 'h.md') })
      await flushPromises()
      const modo = wrapper.get('[data-testid="seletor-modo-documento"]')
      expect(modo.text()).toContain('Integral')
      expect(modo.text()).toContain('Resumo fiel')
      expect(modo.text()).toContain('Inspiração')
      expect((modo.get('input[value="resumo"]').element as unknown as { checked: boolean }).checked).toBe(true)
      const nivel = wrapper.get('[data-testid="seletor-nivel-resumo"]')
      expect(nivel.text()).toContain('Essencial')
      expect(nivel.text()).toContain('Detalhado')
      expect((nivel.get('input[value="equilibrado"]').element as unknown as { checked: boolean }).checked).toBe(true)

      await modo.get('input[value="integral"]').setValue(true)
      await flushPromises()
      const lista = wrapper.emitted('update:modelValue') as Completa[][]
      expect(lista[lista.length - 1][0].modo_documento).toBe('integral')
      expect(wrapper.find('[data-testid="seletor-nivel-resumo"]').exists()).toBe(false)
    })

    it('Sem documento não há seletor de modo', () => {
      const wrapper = abrir_doc({})
      expect(wrapper.find('[data-testid="seletor-modo-documento"]').exists()).toBe(false)
    })

    it('Campos só com PDF', async () => {
      const wrapper = abrir_doc({ documento: new File(['# x'], 'h.md') })
      await flushPromises()
      expect(wrapper.find('[data-testid="seletor-modo-documento"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="campo-pagina-inicio"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="previa-total"]').exists()).toBe(false)
      expect(api.analisar_documento).not.toHaveBeenCalled()

      const arquivo = pdf()
      await wrapper.setProps({ modelValue: { ...base, documento: arquivo } })
      await flushPromises()
      expect(api.analisar_documento).toHaveBeenCalledWith(arquivo)
      expect(wrapper.find('[data-testid="campo-pagina-inicio"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="campo-pagina-fim"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="previa-total"]').text()).toContain('60 páginas · numeração do PDF')
    })

    it('Prévia do intervalo', async () => {
      const wrapper = abrir_doc({ documento: pdf() }, { minutos: 5 })
      await flushPromises()
      await wrapper.setProps({ modelValue: { ...base, documento: (wrapper.props() as { modelValue: Completa }).modelValue.documento, pagina_inicio: '5', pagina_fim: '8' } })
      await flushPromises()
      const soma = analise.tamanhos.slice(4, 8).reduce((a, b) => a + b, 0) + 2 * 3
      const texto = wrapper.find('[data-testid="previa-intervalo"]').text()
      expect(texto).toContain('Começo da página 5')
      expect(texto).toContain('Começo da página 8')
      expect(texto).toContain(String(soma))
      expect(texto).toContain(`${Math.ceil(soma / (5 * 600))} episódio`)
      expect(wrapper.text()).toContain('Numeração do PDF')
    })

    it('Intervalo inválido no wizard', async () => {
      const wrapper = abrir_doc({ documento: pdf() })
      await flushPromises()
      const doc = (wrapper.props() as { modelValue: Completa }).modelValue.documento
      await wrapper.setProps({ modelValue: { ...base, documento: doc, pagina_inicio: '10', pagina_fim: '3' } })
      await flushPromises()
      expect(wrapper.find('[data-testid="campo-pagina-fim"]').text()).toMatch(/depois|antes|existe/)
      expect(wrapper.find('[data-testid="previa-intervalo"]').exists()).toBe(false)
      expect(ultimo_valido(wrapper as never)).toBe(false)
      await wrapper.setProps({ modelValue: { ...base, documento: doc, pagina_inicio: '10', pagina_fim: '99' } })
      await flushPromises()
      expect(wrapper.find('[data-testid="campo-pagina-fim"]').text()).toContain('não existe')
      expect(ultimo_valido(wrapper as never)).toBe(false)
      await wrapper.setProps({ modelValue: { ...base, documento: doc, pagina_inicio: '10', pagina_fim: '12' } })
      await flushPromises()
      expect(ultimo_valido(wrapper as never)).toBe(true)
    })
  })
})
