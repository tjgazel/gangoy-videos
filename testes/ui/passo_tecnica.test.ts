// Tarefa 4.3 (projetos-e-cast) · passo Técnica do wizard: modelo Ollama, resolução e estilo.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { VSelect } from 'vuetify/components'

const api = vi.hoisted(() => ({
  listar_modelos_ollama: vi.fn(),
  listar_loras: vi.fn(),
  ErroApi: class ErroApi extends Error {
    sugestao?: string
    constructor(message: string, _f?: number[], sugestao?: string) {
      super(message)
      this.sugestao = sugestao
    }
  },
}))
vi.mock('../../frontend/src/api', () => api)
vi.mock('../../frontend/src/componentes/projeto/cards_visual.vue', async () => {
  const { defineComponent, h } = await import('vue')
  const ids = ['desenho_2d', 'animacao_3d', 'realista', 'livro_ilustrado']
  return {
    default: defineComponent({
      name: 'CardsVisual',
      props: { modelValue: { type: String, default: null } },
      emits: ['update:modelValue'],
      setup: (props, { emit }) => () =>
        h('div', { 'data-testid': 'cards-visual' }, ids.map((id) =>
          h('button', { type: 'button', 'data-testid': `card-visual-${id}`, onClick: () => emit('update:modelValue', id) }, id))),
    }),
  }
})

import PassoTecnica from '../../frontend/src/componentes/projeto/passo_tecnica.vue'
import { montar } from './montar'

type Tecnica = {
  modelo: string
  resolucao: '720p' | '1080p'
  estilo: string | null
  modo_video: 'ken_burns' | 'movimento'
  modelo_movimento: 'ltx' | 'wan'
  visual: string | null
}
const BASE: Tecnica = { modelo: '', resolucao: '720p', estilo: null, modo_video: 'ken_burns', modelo_movimento: 'ltx', visual: 'desenho_2d' }

async function abrir(valor: Tecnica = BASE) {
  const wrapper = montar(PassoTecnica, { props: { modelValue: valor } })
  await flushPromises()
  return wrapper
}

function ultimo_valido(wrapper: Awaited<ReturnType<typeof abrir>>): boolean | undefined {
  const lista = wrapper.emitted('valido') as boolean[][] | undefined
  return lista?.[lista.length - 1]?.[0]
}

async function abrir_avancado(wrapper: Awaited<ReturnType<typeof abrir>>) {
  await wrapper.get('.v-expansion-panel-title').trigger('click')
  await flushPromises()
}

function seletor(wrapper: Awaited<ReturnType<typeof abrir>>, id: string) {
  return wrapper.findAllComponents(VSelect).find((c) => c.attributes('data-testid') === id)!
}

describe('passo_tecnica', () => {
  beforeEach(() => {
    api.listar_modelos_ollama.mockReset()
    api.listar_loras.mockReset()
    api.listar_loras.mockResolvedValue(['aquarela', 'noir'])
  })

  it('com 2 modelos lista os 2 e valido só fica true depois de escolher um', async () => {
    api.listar_modelos_ollama.mockResolvedValue([
      { nome: 'llama3:8b', tamanho_bytes: 4_700_000_000 },
      { nome: 'qwen3:4b', tamanho_bytes: null },
    ])
    const wrapper = await abrir()
    const modelos = seletor(wrapper, 'campo-modelo')
    const nomes = (modelos.props('items') as Array<{ value: string }>).map((i) => i.value)
    expect(nomes).toEqual(['llama3:8b', 'qwen3:4b'])
    expect(ultimo_valido(wrapper)).toBe(false)

    modelos.vm.$emit('update:modelValue', 'llama3:8b')
    const lista = wrapper.emitted('update:modelValue') as Tecnica[][]
    expect(lista[lista.length - 1][0].modelo).toBe('llama3:8b')
    await wrapper.setProps({ modelValue: { ...BASE, modelo: 'llama3:8b' } })
    expect(ultimo_valido(wrapper)).toBe(true)
  })

  it('com ErroApi 503 mostra a sugestão e "Tentar de novo" chama a API outra vez', async () => {
    api.listar_modelos_ollama.mockRejectedValueOnce(
      new api.ErroApi('Ollama não respondeu', undefined, 'Abra o Ollama e tente de novo.'),
    )
    const wrapper = await abrir()
    expect(wrapper.text()).toContain('Abra o Ollama e tente de novo.')
    expect(ultimo_valido(wrapper)).toBe(false)
    // O resto do passo continua disponível.
    expect(seletor(wrapper, 'campo-resolucao').exists()).toBe(true)

    api.listar_modelos_ollama.mockResolvedValueOnce([{ nome: 'llama3:8b', tamanho_bytes: null }])
    const botao = wrapper.findAll('button').find((b) => b.text().includes('Tentar de novo'))
    expect(botao).toBeDefined()
    await botao!.trigger('click')
    await flushPromises()
    expect(api.listar_modelos_ollama).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).not.toContain('Abra o Ollama')
    expect(seletor(wrapper, 'campo-modelo').exists()).toBe(true)
  })

  it('modelo vazio sem interação não mostra "Escolha um modelo." (só depois de sair do campo)', async () => {
    api.listar_modelos_ollama.mockResolvedValue([{ nome: 'llama3:8b', tamanho_bytes: null }])
    const wrapper = await abrir()
    expect(wrapper.text()).not.toContain('Escolha um modelo.')
    seletor(wrapper, 'campo-modelo').vm.$emit('blur')
    await flushPromises()
    expect(wrapper.text()).toContain('Escolha um modelo.')
  })

  it('a resolução padrão é 720p', async () => {
    api.listar_modelos_ollama.mockResolvedValue([])
    const wrapper = await abrir({ ...BASE, resolucao: '' as unknown as '720p' })
    const lista = wrapper.emitted('update:modelValue') as Tecnica[][]
    expect(lista[lista.length - 1][0].resolucao).toBe('720p')
    const resolucao = seletor(wrapper, 'campo-resolucao')
    expect((resolucao.props('items') as string[])).toEqual(['720p', '1080p'])
  })

  it('o estilo tem "Sem estilo" (null) e as LoRAs', async () => {
    api.listar_modelos_ollama.mockResolvedValue([])
    const wrapper = await abrir()
    await abrir_avancado(wrapper)
    const itens = seletor(wrapper, 'campo-estilo').props('items') as Array<{ title: string; value: string | null }>
    expect(itens[0]).toEqual({ title: 'Sem estilo', value: null })
    expect(itens.map((i) => i.value)).toEqual([null, 'aquarela', 'noir'])
  })

  it('o modo de vídeo tem Ken Burns, LTX-Video (leve) e Wan 2.2 5B (qualidade), com Ken Burns por padrão', async () => {
    api.listar_modelos_ollama.mockResolvedValue([])
    const wrapper = await abrir()
    await abrir_avancado(wrapper)
    const itens = seletor(wrapper, 'campo-modo-video').props('items') as Array<{ title: string; value: string }>
    expect(itens.map((i) => i.title)).toEqual(['Ken Burns', 'LTX-Video (leve)', 'Wan 2.2 5B (qualidade)'])
    expect(seletor(wrapper, 'campo-modo-video').props('modelValue')).toBe('ken_burns')
  })

  it('escolher Wan 2.2 5B (qualidade) emite modo_video movimento e modelo_movimento wan', async () => {
    api.listar_modelos_ollama.mockResolvedValue([{ nome: 'llama3:8b', tamanho_bytes: null }])
    const wrapper = await abrir()
    await abrir_avancado(wrapper)
    seletor(wrapper, 'campo-modo-video').vm.$emit('update:modelValue', 'wan')
    const lista = wrapper.emitted('update:modelValue') as Tecnica[][]
    expect(lista[lista.length - 1][0]).toMatchObject({ modo_video: 'movimento', modelo_movimento: 'wan' })
  })

  it('escolher LTX-Video (leve) emite modo_video movimento e modelo_movimento ltx; Ken Burns volta a ken_burns', async () => {
    api.listar_modelos_ollama.mockResolvedValue([{ nome: 'llama3:8b', tamanho_bytes: null }])
    const wrapper = await abrir()
    await abrir_avancado(wrapper)
    seletor(wrapper, 'campo-modo-video').vm.$emit('update:modelValue', 'ltx')
    let lista = wrapper.emitted('update:modelValue') as Tecnica[][]
    expect(lista[lista.length - 1][0]).toMatchObject({ modo_video: 'movimento', modelo_movimento: 'ltx' })
    seletor(wrapper, 'campo-modo-video').vm.$emit('update:modelValue', 'ken_burns')
    lista = wrapper.emitted('update:modelValue') as Tecnica[][]
    expect(lista[lista.length - 1][0].modo_video).toBe('ken_burns')
  })

  it('os cards de visual aparecem à vista e o modo de vídeo só ao abrir "Avançado"', async () => {
    api.listar_modelos_ollama.mockResolvedValue([])
    const wrapper = await abrir()
    expect(wrapper.find('[data-testid="cards-visual"]').exists()).toBe(true)
    expect(seletor(wrapper, 'campo-modo-video')?.exists()).toBeFalsy()
    await abrir_avancado(wrapper)
    expect(seletor(wrapper, 'campo-modo-video').exists()).toBe(true)
  })

  it('escolher "Animação 3D" emite visual animacao_3d', async () => {
    api.listar_modelos_ollama.mockResolvedValue([])
    const wrapper = await abrir()
    await wrapper.get('[data-testid="card-visual-animacao_3d"]').trigger('click')
    const lista = wrapper.emitted('update:modelValue') as Tecnica[][]
    expect(lista[lista.length - 1][0].visual).toBe('animacao_3d')
  })

  it('mudar o modo de vídeo ou o estilo em "Avançado" grava visual personalizado', async () => {
    api.listar_modelos_ollama.mockResolvedValue([])
    const wrapper = await abrir()
    await abrir_avancado(wrapper)
    seletor(wrapper, 'campo-modo-video').vm.$emit('update:modelValue', 'wan')
    let lista = wrapper.emitted('update:modelValue') as Tecnica[][]
    expect(lista[lista.length - 1][0]).toMatchObject({ visual: 'personalizado', modelo_movimento: 'wan' })
    seletor(wrapper, 'campo-estilo').vm.$emit('update:modelValue', 'noir')
    lista = wrapper.emitted('update:modelValue') as Tecnica[][]
    expect(lista[lista.length - 1][0]).toMatchObject({ visual: 'personalizado', estilo: 'noir' })
  })

  it('sem nenhum modelo instalado mostra o aviso e valido é false', async () => {
    api.listar_modelos_ollama.mockResolvedValue([])
    const wrapper = await abrir()
    expect(wrapper.text()).toContain('Nenhum modelo')
    expect(ultimo_valido(wrapper)).toBe(false)
  })
})
