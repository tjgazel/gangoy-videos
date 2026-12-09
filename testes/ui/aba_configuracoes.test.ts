// aba Configurações: formulário único com "Salvar" (um só atualizar_projeto), diálogo ao mudar a ideia.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { corpo_documento, montar } from './montar'

const GB = 1024 ** 3
const api = vi.hoisted(() => {
  class ErroApi extends Error {}
  return {
    ErroApi,
    atualizar_projeto: vi.fn(),
    gerar_enredo: vi.fn(),
    listar_modelos: vi.fn(),
    listar_modelos_ollama: vi.fn(),
    listar_loras: vi.fn(),
    listar_vozes: vi.fn(),
    listar_pacotes_movimento: vi.fn(),
    instalar_pacote_movimento: vi.fn(),
    obter_vozes_padrao: vi.fn(async () => ({ faltam: 0, aviso: null })),
  }
})
vi.mock('../../frontend/src/api', () => api)
vi.mock('../../frontend/src/stores/fila', () => ({
  useFilaStore: () => ({
    jobs: [], progresso_modelos: {}, carregar: async () => {}, conectar: () => {}, observar: () => () => {}, cancelar: async () => {},
  }),
}))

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

import AbaConfiguracoes from '../../frontend/src/telas/projeto/aba_configuracoes.vue'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'

const projeto = {
  id: 'p1', titulo: 'Lenda', descricao: 'Ideia antiga', modelo: 'llama3', estilo: null, resolucao: '720p',
  duracao_cena_s: 5, num_cenas: 1, modo_voz: 'narrado', voz_narrador: 'voxcpm/padrao-adulto_f1', checkpoint: 'a.safetensors',
  modo_video: 'ken_burns', modelo_movimento: 'ltx', fallback_ken_burns: false, max_min_episodio: 5,
  modo_documento: 'resumo', nivel_resumo: 'detalhado', documento_nome: 'historia.pdf', documento_caracteres: 100, documento_paginas_total: 12,
  documento_pagina_inicio: 1, documento_pagina_fim: 12, alias: 'p1', enredo: 'x', criado_em: 1, atualizado_em: 1,
}
function pacote(id: 'ltx' | 'wan', estado: 'ausente' | 'parcial') {
  return {
    id, nome: id === 'ltx' ? 'LTX-Video' : 'Wan 2.2 5B', estado, tamanho_bytes: 10 * GB,
    faltam_bytes: 5 * GB, vram_min_gb: 6,
    arquivos: [
      { id: `${id}_a`, nome: 'A', tamanho_bytes: 5 * GB, estado: 'instalado' },
      { id: `${id}_b`, nome: 'B', tamanho_bytes: 5 * GB, estado: 'ausente' },
    ],
  }
}
const corpo = corpo_documento

async function montar_aba(extra: object = {}, estado_wan: 'ausente' | 'parcial' = 'ausente') {
  api.listar_pacotes_movimento.mockResolvedValue([pacote('ltx', 'ausente'), pacote('wan', estado_wan)])
  const w = montar(AbaConfiguracoes, { rotas: [{ path: '/sistema', component: { template: '<div />' } }, { path: '/', component: AbaConfiguracoes }] })
  const store = useProjetoAtualStore(w.vm.$pinia)
  store.id = 'p1'
  store.projeto = { ...projeto, ...extra } as never
  const recarregar = vi.spyOn(store, 'recarregar').mockResolvedValue()
  await flushPromises()
  return { w, recarregar }
}
async function abrir_avancado(w: VueWrapper) {
  await w.get('.v-expansion-panel-title').trigger('click')
  await flushPromises()
}
function select_modo(w: VueWrapper) {
  return w.findAllComponents({ name: 'VSelect' }).find((c) => c.attributes('data-testid') === 'select-modo-video')!
}

beforeEach(() => {
  vi.clearAllMocks()
  api.atualizar_projeto.mockImplementation(async (_id: string, c: object) => ({ ...projeto, ...c }))
  api.gerar_enredo.mockResolvedValue({ jobs: [] })
  api.listar_modelos.mockResolvedValue([
    { id: 'a', nome: 'Modelo a', tipo: 'checkpoint', arquivo: 'a.safetensors', tamanho_bytes: 1, url: 'u', estado: 'instalado' },
  ])
  api.listar_modelos_ollama.mockResolvedValue([{ nome: 'llama3', tamanho_bytes: 4 * GB }])
  api.listar_loras.mockResolvedValue(['anime'])
  api.listar_vozes.mockResolvedValue([{ id: 'voxcpm/padrao-adulto_f1', nome: 'Dora', idioma: 'pt-BR', genero: 'f' }])
})

describe('aba_configuracoes', () => {
  it('Avançado recolhido: vê os cards e só vê checkpoint, estilo e modo de vídeo ao abrir', async () => {
    const { w } = await montar_aba()
    expect(w.find('[data-testid="card-visual-livro_ilustrado"]').exists()).toBe(true)
    for (const t of ['select-checkpoint', 'select-estilo', 'select-modo-video']) expect(w.find(`[data-testid="${t}"]`).exists()).toBe(false)
    await abrir_avancado(w)
    for (const t of ['select-checkpoint', 'select-estilo', 'select-modo-video']) expect(w.find(`[data-testid="${t}"]`).exists()).toBe(true)
    w.unmount()
  })

  it('escolher o card Livro ilustrado e salvar manda visual livro_ilustrado', async () => {
    const { w } = await montar_aba()
    await w.get('[data-testid="card-visual-livro_ilustrado"]').trigger('click')
    await w.get('[data-testid="btn-salvar-config"]').trigger('click')
    await flushPromises()
    expect(api.atualizar_projeto).toHaveBeenCalledTimes(1)
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ visual: 'livro_ilustrado' }))
    w.unmount()
  })

  it('Salvar o modo de vídeo grava movimento/ltx e visual personalizado num único atualizar_projeto', async () => {
    const { w, recarregar } = await montar_aba()
    await abrir_avancado(w)
    select_modo(w).vm.$emit('update:modelValue', 'ltx')
    await flushPromises()
    expect(api.atualizar_projeto).not.toHaveBeenCalled()
    await w.get('[data-testid="btn-salvar-config"]').trigger('click')
    await flushPromises()
    expect(api.atualizar_projeto).toHaveBeenCalledTimes(1)
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ modo_video: 'movimento', modelo_movimento: 'ltx', visual: 'personalizado', descricao: 'Ideia antiga' }))
    expect(api.gerar_enredo).not.toHaveBeenCalled()
    expect(recarregar).toHaveBeenCalled()
    w.unmount()
  })

  it('Ideia nova: cancelar não salva; confirmar salva e gera o enredo', async () => {
    const { w, recarregar } = await montar_aba()
    await w.get('[data-testid="campo-ideia"] textarea').setValue('Ideia nova')
    await w.get('[data-testid="btn-salvar-config"]').trigger('click')
    await flushPromises()
    expect(corpo().querySelector('[data-testid="dialogo-ideia"]')!.textContent).toContain('O plano e as cenas serão gerados de novo')
    corpo().querySelector('[data-testid="cancelar-ideia"]')!.click()
    await flushPromises()
    expect(api.atualizar_projeto).not.toHaveBeenCalled()
    expect(api.gerar_enredo).not.toHaveBeenCalled()

    await w.get('[data-testid="btn-salvar-config"]').trigger('click')
    await flushPromises()
    corpo().querySelector('[data-testid="confirmar-ideia"]')!.click()
    await flushPromises()
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ descricao: 'Ideia nova' }))
    expect(api.gerar_enredo).toHaveBeenCalledWith('p1')
    expect(api.atualizar_projeto.mock.invocationCallOrder[0]).toBeLessThan(api.gerar_enredo.mock.invocationCallOrder[0])
    expect(recarregar).toHaveBeenCalled()
    w.unmount()
  })

  it('Três modos e estado dos pesos', async () => {
    const { w } = await montar_aba({ modo_video: 'movimento', modelo_movimento: 'wan' }, 'parcial')
    await abrir_avancado(w)
    const itens = select_modo(w).props('items') as Array<{ valor: string; titulo: string }>
    expect(itens.map((i) => i.valor)).toEqual(['ken_burns', 'ltx', 'wan'])
    expect(select_modo(w).props('modelValue')).toBe('wan')
    expect(itens.find((i) => i.valor === 'wan')!.titulo).toBe('Wan 2.2 5B (qualidade)')
    expect(w.get('[data-testid="pacote-wan"]').text()).toContain('parcial')
    expect(w.get('[data-testid="pacote-instalar"]').text()).toContain('Instalar pesos (5.0 GB)')
    expect(w.find('[data-testid="switch-fallback-ken-burns"]').exists()).toBe(true)
    w.unmount()
  })

  it('mostra o modo do documento e salva a troca de modo e nível', async () => {
    const { w } = await montar_aba()
    const modo = w.get('[data-testid="seletor-modo-documento"]')
    expect((modo.get('input[value="resumo"]').element as unknown as { checked: boolean }).checked).toBe(true)
    const nivel = w.get('[data-testid="seletor-nivel-resumo"]')
    expect((nivel.get('input[value="detalhado"]').element as unknown as { checked: boolean }).checked).toBe(true)
    await nivel.get('input[value="essencial"]').setValue(true)
    await w.get('[data-testid="btn-salvar-config"]').trigger('click')
    await flushPromises()
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ modo_documento: 'resumo', nivel_resumo: 'essencial' }))

    await w.get('[data-testid="seletor-modo-documento"] input[value="inspiracao"]').setValue(true)
    await flushPromises()
    expect(w.find('[data-testid="seletor-nivel-resumo"]').exists()).toBe(false)
    await w.get('[data-testid="btn-salvar-config"]').trigger('click')
    await flushPromises()
    expect(api.atualizar_projeto).toHaveBeenLastCalledWith('p1', expect.objectContaining({ modo_documento: 'inspiracao' }))
    w.unmount()
  })

  it('sem documento não mostra o seletor de modo', async () => {
    const { w } = await montar_aba({ documento_nome: null, documento_paginas_total: null })
    expect(w.find('[data-testid="seletor-modo-documento"]').exists()).toBe(false)
    w.unmount()
  })

  it('o documento é só leitura', async () => {
    const { w } = await montar_aba()
    const leitura = w.get('[data-testid="config-documento"]')
    expect(leitura.text()).toContain('historia.pdf')
    expect(leitura.text()).toContain('12')
    expect(leitura.find('input, textarea').exists()).toBe(false)
    expect(w.find('[data-testid="config-minutos"]').exists()).toBe(false)
    w.unmount()
  })

  function select_duracao(w: VueWrapper) {
    return w.findAllComponents({ name: 'VSelect' }).find((c) => c.attributes('data-testid') === 'select-duracao')!
  }

  it('Duração: sem documento salva sem gerar o enredo e mostra o aviso', async () => {
    const { w } = await montar_aba({ documento_nome: null })
    expect(select_duracao(w).props('modelValue')).toBe(5)
    expect((select_duracao(w).props('items') as number[])).toEqual([3, 4, 5, 6, 7, 8, 9, 10])
    select_duracao(w).vm.$emit('update:modelValue', 8)
    await flushPromises()
    await w.get('[data-testid="btn-salvar-config"]').trigger('click')
    await flushPromises()
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ max_min_episodio: 8 }))
    expect(api.gerar_enredo).not.toHaveBeenCalled()
    expect(w.get('[data-testid="aviso-duracao"]').text()).toContain('A duração nova vale para os episódios ainda não gerados.')
    w.unmount()
  })

  it('Duração: com documento pede confirmação; cancelar não grava, confirmar grava e gera o enredo', async () => {
    const { w } = await montar_aba()
    select_duracao(w).vm.$emit('update:modelValue', 8)
    await flushPromises()
    await w.get('[data-testid="btn-salvar-config"]').trigger('click')
    await flushPromises()
    expect(corpo().querySelector('[data-testid="dialogo-ideia"]')!.textContent).toContain(
      'A divisão do documento em episódios muda com a duração. O plano e as cenas serão gerados de novo.',
    )
    corpo().querySelector('[data-testid="cancelar-ideia"]')!.click()
    await flushPromises()
    expect(api.atualizar_projeto).not.toHaveBeenCalled()

    await w.get('[data-testid="btn-salvar-config"]').trigger('click')
    await flushPromises()
    corpo().querySelector('[data-testid="confirmar-ideia"]')!.click()
    await flushPromises()
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ max_min_episodio: 8 }))
    expect(api.gerar_enredo).toHaveBeenCalledWith('p1')
    w.unmount()
  })

  it('mostra o erro da API no formulário', async () => {
    api.atualizar_projeto.mockRejectedValue(new Error('Título inválido'))
    const { w } = await montar_aba()
    await w.get('[data-testid="btn-salvar-config"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="erro-config-aba"]').text()).toContain('Título inválido')
    w.unmount()
  })
})

describe('aba_configuracoes: estilo e checkpoint', () => {
  it('mostra o texto do checkpoint escolhido e grava o novo valor ao salvar', async () => {
    api.listar_modelos.mockResolvedValue([
      { id: 'a', nome: 'Modelo a', tipo: 'checkpoint', arquivo: 'a.safetensors', descricao: 'Texto do a', gatilho: '', estado: 'instalado' },
      { id: 'b', nome: 'Modelo b', tipo: 'checkpoint', arquivo: 'b.safetensors', descricao: 'Texto do b', gatilho: '', estado: 'instalado' },
    ])
    const { w } = await montar_aba()
    await abrir_avancado(w)
    const sel = () => w.findAllComponents({ name: 'VSelect' }).find((c) => c.attributes('data-testid') === 'select-checkpoint')!
    expect(w.get('[data-testid="select-checkpoint"]').text()).toContain('Texto do a')
    sel().vm.$emit('update:modelValue', 'b.safetensors')
    await flushPromises()
    expect(w.get('[data-testid="select-checkpoint"]').text()).toContain('Texto do b')
    await w.get('[data-testid="btn-salvar-config"]').trigger('click')
    await flushPromises()
    expect(api.atualizar_projeto).toHaveBeenCalledWith('p1', expect.objectContaining({ checkpoint: 'b.safetensors' }))
    w.unmount()
  })
})
