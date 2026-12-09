// Aba Plano (tarefa 2.4): só o plano da história (progresso do job de enredo, edição, aprovação, gerar de novo, replanejar).
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick } from 'vue'
import { criar_vuetify } from '../../frontend/src/vuetify'
import { corpo_documento } from './montar'

const api = vi.hoisted(() => ({
  gerar_enredo: vi.fn(),
  listar_episodios: vi.fn().mockResolvedValue({ plano_aprovado: true, episodios: [] }),
  aprovar_plano: vi.fn(),
  salvar_plano: vi.fn(),
  replanejar_plano: vi.fn(),
  listar_fatos: vi.fn(),
  extrair_fatos: vi.fn(),
  atualizar_projeto: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)
const push = vi.hoisted(() => vi.fn())
vi.mock('vue-router', () => ({ onBeforeRouteLeave: vi.fn(), useRouter: () => ({ push }) }))

import AbaPlano from '../../frontend/src/telas/projeto/aba_plano.vue'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'
import { useFilaStore } from '../../frontend/src/stores/fila'

function job(status: string, extra: object = {}) {
  return {
    id: 'j1', nome: 'gerar_enredo', gpu: null, prioridade: 'interativo', status, mensagem: null, sugestao: null,
    referencia: 'enredo:p1:final', progresso: 0, etapa: null, cancelado_em: null, criado_em: 1, ...extra,
  }
}

const base = { concluido: false, memoria: null, final: { existe: true, desatualizado: false }, momentos: ['a'], duracao_s: 10 }
const ep = (numero: number, extra: object = {}) => ({
  ...base, numero, titulo: `Ep ${numero}`, resumo: 'r', cenas: 3, estado: 'pronto', concluido: true, ...extra,
})
const pendente = (numero: number) => ep(numero, { cenas: 0, estado: 'pendente', concluido: false })

async function montar_aba(episodios: object[] | null = null, aprovado = true, enredo: string | null = 'Era uma vez.') {
  api.listar_episodios.mockReset().mockResolvedValue({ plano_aprovado: aprovado, episodios: episodios ?? [] })
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useProjetoAtualStore()
  store.id = 'p1'
  store.projeto = { id: 'p1', titulo: 'Lenda', enredo } as never
  const recarregar = vi.spyOn(store, 'recarregar').mockResolvedValue()
  const fila = useFilaStore()
  const wrapper = mount(AbaPlano, { global: { plugins: [criar_vuetify(), pinia] } })
  await flushPromises()
  return { wrapper, recarregar, fila, store }
}

function digitar(corpo: { querySelector(s: string): unknown }, seletor: string, valor: string) {
  const campo = corpo.querySelector(seletor) as { value: string; dispatchEvent(e: unknown): void }
  campo.value = valor
  campo.dispatchEvent(new (globalThis as unknown as { Event: new (t: string) => unknown }).Event('input'))
}

describe('aba_plano', () => {
  it('não traz ideia, lista de episódios, concluir nem memória', async () => {
    const { wrapper } = await montar_aba([ep(1), pendente(2)])
    expect(wrapper.find('[data-testid="plano-roteiro"]').exists()).toBe(true)
    for (const t of ['secao-lore', 'lista-episodios', 'cartao-enredo', 'episodio-1']) {
      expect(wrapper.find(`[data-testid="${t}"]`).exists()).toBe(false)
    }
    wrapper.unmount()
  })

  it('job executando mostra o progresso e desabilita gerar; ao concluir recarrega', async () => {
    const { wrapper, recarregar, fila } = await montar_aba([pendente(1)], false)
    fila.jobs = [job('executando', { progresso: 40, etapa: 'Escrevendo cenas' }) as never]
    await nextTick()
    expect(wrapper.find('[data-testid="progresso-percentual"]').text()).toContain('40')
    expect(wrapper.find('[data-testid="btn-gerar-enredo"]').attributes('disabled')).toBeDefined()
    fila.jobs = [job('concluido', { progresso: 100 }) as never]
    await flushPromises()
    expect(recarregar).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('editar e salvar: salvar_plano recebe o título novo e a lista é atualizada', async () => {
    const { wrapper, recarregar } = await montar_aba([pendente(1)], false)
    api.salvar_plano.mockReset().mockResolvedValue({ plano_aprovado: false, episodios: [{ ...pendente(1), titulo: 'Novo' }] })
    await wrapper.find('[data-testid="plano-titulo-1"] input').setValue('Novo')
    await wrapper.find('[data-testid="plano-salvar"]').trigger('click')
    await flushPromises()
    expect(api.salvar_plano.mock.calls[0][0]).toBe('p1')
    expect(api.salvar_plano.mock.calls[0][1].episodios[0].titulo).toBe('Novo')
    expect(recarregar).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('acrescentar e remover: salva a lista renumerada', async () => {
    const { wrapper } = await montar_aba([pendente(1), pendente(2)], false)
    api.salvar_plano.mockReset().mockResolvedValue({ plano_aprovado: false, episodios: [pendente(1)] })
    await wrapper.find('[data-testid="plano-acrescentar"]').trigger('click')
    await wrapper.find('[data-testid="plano-titulo-3"] input').setValue('Epílogo')
    await wrapper.find('[data-testid="plano-resumo-3"] textarea').setValue('Depois de tudo.')
    await wrapper.find('[data-testid="plano-momentos-3"] textarea').setValue('Cena A')
    await wrapper.find('[data-testid="plano-remover-1"]').trigger('click')
    await wrapper.find('[data-testid="plano-salvar"]').trigger('click')
    await flushPromises()
    const eps = api.salvar_plano.mock.calls[0][1].episodios as Array<{ numero: number; titulo: string }>
    expect(eps.map((e) => e.numero)).toEqual([1, 2])
    expect(eps.map((e) => e.titulo)).toEqual(['Ep 2', 'Epílogo'])
    wrapper.unmount()
  })

  it('acrescentar depois da aprovação: só os episódios sem cenas têm Remover', async () => {
    const { wrapper } = await montar_aba([ep(1), pendente(2), pendente(3)], true)
    expect(wrapper.find('[data-testid="aviso-aprovar-plano"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="btn-aprovar-plano"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="plano-acrescentar"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="plano-remover-1"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="plano-remover-2"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('aprovar: mostra o aviso, aprova e navega para os episódios', async () => {
    const { wrapper } = await montar_aba([pendente(1), pendente(2)], false)
    api.aprovar_plano.mockReset().mockResolvedValue({ jobs: [] })
    api.salvar_plano.mockReset()
    push.mockClear()
    expect(wrapper.find('[data-testid="aviso-aprovar-plano"]').text()).toBe('Revise o plano e aprove para gerar o episódio 1.')
    await wrapper.find('[data-testid="btn-aprovar-plano"]').trigger('click')
    await flushPromises()
    expect(api.aprovar_plano).toHaveBeenCalledWith('p1')
    expect(api.salvar_plano).not.toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith('/projetos/p1/episodios')
    wrapper.unmount()
  })

  it('aprovar com edições não salvas salva antes de aprovar', async () => {
    const { wrapper } = await montar_aba([pendente(1)], false)
    const ordem: string[] = []
    api.salvar_plano.mockReset().mockImplementation(async () => {
      ordem.push('salvar')
      return { plano_aprovado: false, episodios: [pendente(1)] }
    })
    api.aprovar_plano.mockReset().mockImplementation(async () => {
      ordem.push('aprovar')
      return { jobs: [] }
    })
    push.mockClear()
    await wrapper.find('[data-testid="plano-titulo-1"] input').setValue('Outro')
    await wrapper.find('[data-testid="btn-aprovar-plano"]').trigger('click')
    await flushPromises()
    expect(ordem).toEqual(['salvar', 'aprovar'])
    expect(push).toHaveBeenCalledWith('/projetos/p1/episodios')
    wrapper.unmount()
  })

  it('ajuste com instrução: o diálogo manda a instrução (sem espaços nas pontas) para a API', async () => {
    api.gerar_enredo.mockReset().mockResolvedValue({ jobs: [] })
    const { wrapper } = await montar_aba([ep(1)])
    const botao = wrapper.find('[data-testid="btn-gerar-enredo"]')
    expect(botao.text()).toContain('Gerar o plano de novo')
    await botao.trigger('click')
    await flushPromises()
    expect(api.gerar_enredo).not.toHaveBeenCalled()
    const corpo = corpo_documento()
    expect(corpo.querySelector('[data-testid="dialogo-gerar-plano"]')!.textContent).toContain(
      'O plano atual e as cenas serão substituídos.',
    )
    digitar(corpo, '[data-testid="campo-instrucao"] textarea', '  Menos episódios ')
    await flushPromises()
    corpo.querySelector('[data-testid="confirmar-gerar-plano"]')!.click()
    await flushPromises()
    expect(api.gerar_enredo).toHaveBeenCalledWith('p1', 'Menos episódios')
    wrapper.unmount()
  })

  describe('Replanejar', () => {
    it('com instrução: botão visível, escreve e confirma', async () => {
      api.replanejar_plano.mockReset().mockResolvedValue({ jobs: [] })
      const { wrapper } = await montar_aba([ep(1), pendente(2), pendente(3)])
      await wrapper.find('[data-testid="btn-replanejar"]').trigger('click')
      await flushPromises()
      const corpo = corpo_documento()
      digitar(corpo, '[data-testid="campo-replanejar"] textarea', ' a Lia vai embora ')
      await flushPromises()
      corpo.querySelector('[data-testid="confirmar-replanejar"]')!.click()
      await flushPromises()
      expect(api.replanejar_plano).toHaveBeenCalledWith('p1', 'a Lia vai embora')
      wrapper.unmount()
    })

    it('sem botão com documento', async () => {
      const { wrapper } = await montar_aba([ep(1, { paginas: '1–3' }), pendente(2)])
      expect(wrapper.find('[data-testid="btn-replanejar"]').exists()).toBe(false)
      wrapper.unmount()
    })

    it('sem botão com episódio gerado não concluído', async () => {
      const { wrapper } = await montar_aba([ep(1), ep(2, { concluido: false }), pendente(3)])
      expect(wrapper.find('[data-testid="btn-replanejar"]').exists()).toBe(false)
      wrapper.unmount()
    })

    it('sem botão com job de enredo ativo', async () => {
      const { wrapper, fila } = await montar_aba([ep(1), pendente(2)])
      expect(wrapper.find('[data-testid="btn-replanejar"]').exists()).toBe(true)
      fila.jobs = [job('executando', { referencia: 'enredo:p1:replanejar' }) as never]
      await nextTick()
      expect(wrapper.find('[data-testid="btn-replanejar"]').exists()).toBe(false)
      wrapper.unmount()
    })
  })

  it('job com erro mostra a sugestão e Gerar de novo', async () => {
    api.gerar_enredo.mockReset().mockResolvedValue({ jobs: [] })
    const { wrapper, fila } = await montar_aba(null, false, null)
    fila.jobs = [job('erro', { mensagem: 'Ollama fora', sugestao: 'Abra o Ollama.' }) as never]
    await nextTick()
    const alerta = wrapper.find('[data-testid="alerta-erro-geracao"]')
    expect(alerta.text()).toContain('Ollama fora')
    expect(alerta.text()).toContain('Abra o Ollama.')
    const botao = wrapper.find('[data-testid="btn-gerar-enredo"]')
    expect(botao.text()).toContain('Gerar de novo')
    await botao.trigger('click')
    await flushPromises()
    expect(api.gerar_enredo).toHaveBeenCalledWith('p1')
    wrapper.unmount()
  })

  it('falha ao enfileirar (ErroApi) mostra mensagem e sugestão', async () => {
    api.gerar_enredo.mockReset().mockRejectedValue(Object.assign(new Error('Ollama fora'), { sugestao: 'Abra o Ollama.' }))
    const { wrapper, recarregar } = await montar_aba(null, false, null)
    await wrapper.find('[data-testid="btn-gerar-enredo"]').trigger('click')
    await flushPromises()
    const alerta = wrapper.find('[data-testid="alerta-erro-geracao"]')
    expect(alerta.text()).toContain('Ollama fora')
    expect(alerta.text()).toContain('Abra o Ollama.')
    expect(recarregar).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

// resumo-fiel-documento · 4.2 · Fatos do documento na aba Plano (modo resumo).
describe('aba_plano · modo resumo', () => {
  const recarregar_lista = vi.fn()
  const ListaFatosStub = defineComponent({
    name: 'ListaFatos',
    props: { projetoId: String },
    emits: ['alterado', 'nivel'],
    setup(_p, { expose }) {
      expose({ recarregar: recarregar_lista })
      return () => h('div', { 'data-testid': 'lista-fatos-stub' })
    },
  })
  const fato = { id: 'f1', ordem: 1, texto: 'x', pagina: 1, importancia: 'essencial', personagens: [], selecionado: true, episodio: null, travado: false }
  const resposta = (n: number) => ({
    nivel: 'equilibrado',
    fatos: n ? [fato] : [],
    estimativa: { fatos: n, minutos: n * 2, episodios: n ? 1 : 0, fatos_por_episodio: n },
  })

  async function montar_resumo(fatos: number, extra: object = {}) {
    api.listar_episodios.mockReset().mockResolvedValue({ plano_aprovado: false, episodios: [] })
    api.listar_fatos.mockReset().mockResolvedValue(resposta(fatos))
    api.extrair_fatos.mockReset().mockResolvedValue({ jobs: [{ id: 'jf', referencia: 'fatos:p1' }] })
    api.atualizar_projeto.mockReset().mockResolvedValue({})
    api.gerar_enredo.mockReset().mockResolvedValue({})
    recarregar_lista.mockReset()
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useProjetoAtualStore()
    store.id = 'p1'
    store.projeto = { id: 'p1', titulo: 'Lenda', enredo: null, modo_documento: 'resumo', documento_nome: 'livro.pdf', ...extra } as never
    const recarregar = vi.spyOn(store, 'recarregar').mockResolvedValue()
    const fila = useFilaStore()
    const wrapper = mount(AbaPlano, {
      global: { plugins: [criar_vuetify(), pinia], stubs: { ListaFatos: ListaFatosStub, lista_fatos: ListaFatosStub } },
    })
    await flushPromises()
    return { wrapper, recarregar, fila, store }
  }

  it('sem fatos: mostra Extrair fatos, chama a API e acompanha o job até recarregar a lista', async () => {
    const { wrapper, fila } = await montar_resumo(0)
    expect(wrapper.find('[data-testid="btn-gerar-enredo"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="lista-fatos-stub"]').exists()).toBe(false)
    await wrapper.find('[data-testid="btn-extrair-fatos"]').trigger('click')
    await flushPromises()
    expect(api.extrair_fatos).toHaveBeenCalledWith('p1')
    fila.jobs = [job('executando', { id: 'jf', nome: 'extrair_fatos', referencia: 'fatos:p1', progresso: 30 }) as never]
    await nextTick()
    expect(wrapper.find('[data-testid="progresso-percentual"]').text()).toContain('30')
    api.listar_fatos.mockResolvedValue(resposta(1))
    fila.jobs = [job('concluido', { id: 'jf', nome: 'extrair_fatos', referencia: 'fatos:p1', progresso: 100 }) as never]
    await flushPromises()
    expect(api.listar_fatos).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="lista-fatos-stub"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('com fatos: mostra a lista e Gerar episódios habilitado, que gera o plano', async () => {
    const { wrapper } = await montar_resumo(1)
    expect(wrapper.find('[data-testid="lista-fatos-stub"]').exists()).toBe(true)
    const btn = wrapper.find('[data-testid="btn-gerar-episodios"]')
    expect(btn.attributes('disabled')).toBeUndefined()
    await btn.trigger('click')
    await flushPromises()
    expect(api.gerar_enredo).toHaveBeenCalledWith('p1')
    wrapper.unmount()
  })

  it('Gerar episódios desabilitado sem fatos marcados', async () => {
    const { wrapper } = await montar_resumo(1)
    wrapper.findComponent(ListaFatosStub).vm.$emit('alterado', { ...resposta(1), estimativa: { fatos: 0, minutos: 0, episodios: 0, fatos_por_episodio: 0 } })
    await nextTick()
    expect(wrapper.find('[data-testid="btn-gerar-episodios"]').attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })

  it('Extrair de novo pede confirmação antes de chamar a API', async () => {
    const { wrapper } = await montar_resumo(1)
    await wrapper.find('[data-testid="btn-extrair-de-novo"]').trigger('click')
    await flushPromises()
    expect(api.extrair_fatos).not.toHaveBeenCalled()
    const corpo = corpo_documento()
    expect(corpo.textContent).toContain('Os fatos não usados em episódios serão substituídos.')
    ;(corpo.querySelector('[data-testid="confirmar-extrair-de-novo"]') as unknown as { click(): void }).click()
    await flushPromises()
    expect(api.extrair_fatos).toHaveBeenCalledWith('p1')
    wrapper.unmount()
  })

  it('trocar o nível salva nivel_resumo e recarrega a lista', async () => {
    const { wrapper } = await montar_resumo(1)
    wrapper.findComponent(ListaFatosStub).vm.$emit('nivel', 'detalhado')
    await flushPromises()
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', { nivel_resumo: 'detalhado' })
    expect(recarregar_lista).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('modo integral mantém o fluxo antigo', async () => {
    const { wrapper } = await montar_resumo(1, { modo_documento: 'integral' })
    expect(wrapper.find('[data-testid="btn-gerar-enredo"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="btn-extrair-fatos"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="lista-fatos-stub"]').exists()).toBe(false)
    expect(api.listar_fatos).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('modo resumo sem documento mantém o fluxo antigo', async () => {
    const { wrapper } = await montar_resumo(1, { documento_nome: null })
    expect(wrapper.find('[data-testid="btn-gerar-enredo"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="lista-fatos-stub"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
