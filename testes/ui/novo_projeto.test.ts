// Tarefa 4.4 (projetos-e-cast) · wizard "Novo projeto": cria projeto, sementes e enfileira o enredo.
// estudio-base · 4.5 · D9 · o wizard vive em /canais/:id/series/nova: recebe o canal pela rota e o mostra.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

const api = vi.hoisted(() => ({
  criar_projeto: vi.fn(),
  criar_personagem: vi.fn(),
  gerar_enredo: vi.fn(),
  enviar_documento: vi.fn(),
  listar_modelos_ollama: vi.fn(),
  listar_loras: vi.fn(),
  ler_canal: vi.fn(),
}))
// Valores extras que os stubs dos passos emitem (documento e minutos), por teste.
const extra = vi.hoisted(() => ({ ideia: {} as Record<string, unknown>, tecnica: {} as Record<string, unknown> }))
vi.mock('../../frontend/src/api', () => api)

// Passos trocados por stubs que já entregam valores válidos (cada passo tem teste próprio: 4.2 e 4.3).
vi.mock('../../frontend/src/componentes/projeto/passo_ideia.vue', async () => {
  const { defineComponent, h, onMounted } = await import('vue')
  return {
    default: defineComponent({
      props: ['modelValue'],
      emits: ['update:modelValue', 'valido'],
      setup(p, { emit }) {
        onMounted(() => {
          emit('update:modelValue', { titulo: 'Lenda', lore: 'Um mundo.', sementes: ['Ana', 'Beto'], documento: null, ...extra.ideia })
          emit('valido', true)
        })
        return () =>
          h('div', { 'data-testid': 'passo-ideia' }, [
            h('button', {
              'data-testid': 'remover-sementes',
              onClick: () => emit('update:modelValue', { ...p.modelValue, sementes: [] }),
            }),
          ])
      },
    }),
  }
})
vi.mock('../../frontend/src/componentes/projeto/passo_tecnica.vue', async () => {
  const { defineComponent, h, onMounted } = await import('vue')
  return {
    default: defineComponent({
      props: ['modelValue', 'modoVoz'],
      emits: ['update:modelValue', 'update:modoVoz', 'valido'],
      setup(p, { emit }) {
        onMounted(() => {
          emit('update:modelValue', { modelo: 'llama3:8b', resolucao: '1080p', estilo: 'aquarela', max_min_episodio: 5, visual: 'animacao_3d', ...extra.tecnica })
          emit('valido', true)
        })
        // Mostra o valor do seletor "Vozes" e deixa o teste escolher "Um narrador" (o v-select real tem teste próprio).
        return () =>
          h('div', { 'data-testid': 'passo-tecnica' }, [
            h('span', { 'data-testid': 'campo-vozes' }, p.modoVoz === 'personagens' ? 'Uma voz por personagem' : 'Um narrador'),
            h('button', { 'data-testid': 'escolher-narrador', onClick: () => emit('update:modoVoz', 'narrado') }),
          ])
      },
    }),
  }
})

import NovoProjeto from '../../frontend/src/telas/novo_projeto.vue'
import { montar } from './montar'

const ROTAS = [
  { path: '/', component: { template: '<div />' } },
  { path: '/canais/:id/series/nova', component: { template: '<div />' } },
]

// Monta o wizard na rota do canal c1 (o router de teste não tem router-view: o componente lê a rota atual).
async function abrir(canal = 'c1') {
  const wrapper = montar(NovoProjeto, { rotas: ROTAS })
  await wrapper.vm.$router.push(`/canais/${canal}/series/nova`)
  await flushPromises()
  const push = vi.spyOn(wrapper.vm.$router, 'push').mockResolvedValue(undefined)
  return { wrapper, push }
}

async function preencher_e_criar(wrapper: Awaited<ReturnType<typeof abrir>>['wrapper']) {
  await wrapper.find('[data-testid="btn-continuar"]').trigger('click')
  await flushPromises()
  await wrapper.find('[data-testid="btn-criar"]').trigger('click')
  await flushPromises()
}

describe('novo_projeto', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    extra.ideia = {}
    extra.tecnica = {}
    api.criar_projeto.mockResolvedValue({ id: 'p9' })
    api.criar_personagem.mockResolvedValue({})
    api.gerar_enredo.mockResolvedValue({ jobs: [{ id: 'j1', referencia: 'enredo:p9:final' }] })
    api.ler_canal.mockImplementation(async (id: string) => {
      if (id !== 'c1') throw Object.assign(new Error('Canal não encontrado.'), { status: 404 })
      return { id: 'c1', nome: 'Gangoy Bíblia', referencias: [] }
    })
  })

  it('mostra o nome do canal no topo do wizard e o Voltar leva às séries do canal', async () => {
    const { wrapper } = await abrir()
    expect(api.ler_canal).toHaveBeenCalledWith('c1')
    expect(wrapper.find('h1').text()).toBe('Nova série em Gangoy Bíblia')
    expect(wrapper.find('[data-testid="btn-voltar"]').attributes('href')).toBe('/canais/c1/series')
    wrapper.unmount()
  })

  it('canal inexistente: mensagem e link de volta para /canais, sem wizard', async () => {
    const { wrapper } = await abrir('nao-existe')
    expect(wrapper.find('[data-testid="canal-inexistente"]').text()).toContain('Canal não encontrado')
    expect(wrapper.find('[data-testid="link-canais"]').attributes('href')).toBe('/canais')
    expect(wrapper.find('[data-testid="wizard-novo-projeto"]').exists()).toBe(false)
    expect(api.criar_projeto).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('Wizard cria e abre o roteiro: projeto com canal_id da rota, sem num_cenas/duracao_cena_s, 2 sementes só com nome, enredo e navegação ao roteiro', async () => {
    const { wrapper, push } = await abrir()
    await preencher_e_criar(wrapper)

    expect(api.criar_projeto).toHaveBeenCalledTimes(1)
    const corpo = api.criar_projeto.mock.calls[0][0]
    expect(corpo).toMatchObject({ canal_id: 'c1', titulo: 'Lenda', modelo: 'llama3:8b', resolucao: '1080p', estilo: 'aquarela', visual: 'animacao_3d' })
    expect(corpo).not.toHaveProperty('num_cenas')
    expect(corpo).not.toHaveProperty('duracao_cena_s')

    expect(api.criar_personagem).toHaveBeenCalledTimes(2)
    expect(api.criar_personagem).toHaveBeenNthCalledWith(1, 'p9', { nome: 'Ana' })
    expect(api.criar_personagem).toHaveBeenNthCalledWith(2, 'p9', { nome: 'Beto' })
    expect(api.gerar_enredo).toHaveBeenCalledWith('p9')
    expect(push).toHaveBeenCalledWith('/projetos/p9/roteiro')
    // ordem: projeto → personagens → enredo
    expect(api.criar_projeto.mock.invocationCallOrder[0]).toBeLessThan(api.criar_personagem.mock.invocationCallOrder[0])
    expect(api.criar_personagem.mock.invocationCallOrder[1]).toBeLessThan(api.gerar_enredo.mock.invocationCallOrder[0])
    wrapper.unmount()
  })

  it('falha em gerar_enredo ainda navega ao roteiro', async () => {
    api.gerar_enredo.mockRejectedValue(new Error('Ollama fora'))
    const { wrapper, push } = await abrir()
    await preencher_e_criar(wrapper)
    expect(push).toHaveBeenCalledWith('/projetos/p9/roteiro')
    wrapper.unmount()
  })

  it('falha numa semente ainda enfileira o enredo e navega', async () => {
    api.criar_personagem.mockRejectedValueOnce(new Error('falhou'))
    const { wrapper, push } = await abrir()
    await preencher_e_criar(wrapper)
    expect(api.gerar_enredo).toHaveBeenCalledWith('p9')
    expect(push).toHaveBeenCalledWith('/projetos/p9/roteiro')
    wrapper.unmount()
  })

  it('falha em criar_projeto mostra o erro e não navega', async () => {
    api.criar_projeto.mockRejectedValue(new Error('Título duplicado'))
    const { wrapper, push } = await abrir()
    await preencher_e_criar(wrapper)
    expect(wrapper.find('[data-testid="alerta-erro"]').text()).toContain('Título duplicado')
    expect(api.gerar_enredo).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('Campos no wizard: campo de arquivo com accept certo e minutos valendo 5', async () => {
    api.listar_modelos_ollama.mockResolvedValue([{ nome: 'llama3:8b', tamanho_bytes: null }])
    api.listar_loras.mockResolvedValue([])
    const Ideia = (await vi.importActual<{ default: object }>('../../frontend/src/componentes/projeto/passo_ideia.vue')).default
    const Tecnica = (await vi.importActual<{ default: object }>('../../frontend/src/componentes/projeto/passo_tecnica.vue')).default
    const w1 = montar(Ideia, { props: { modelValue: { titulo: '', lore: '', sementes: [], documento: null } } })
    await flushPromises()
    expect(w1.find('[data-testid="campo-documento"] input[type="file"]').attributes('accept')).toBe('.txt,.md,.pdf')
    w1.unmount()
    const w2 = montar(Tecnica, {
      props: { modelValue: { modelo: 'llama3:8b', resolucao: '720p', estilo: null, modo_video: 'ken_burns', modelo_movimento: 'ltx', max_min_episodio: 5 } },
    })
    await flushPromises()
    expect((w2.find('[data-testid="campo-max-min-episodio"] input').element as unknown as { value: string }).value).toBe('5')
    w2.unmount()
  })

  it('Wizard com documento: 7 minutos, documento enviado antes do enredo e rota ao roteiro', async () => {
    const arquivo = new File(['# História'], 'historia.md', { type: 'text/markdown' })
    extra.ideia = { documento: arquivo }
    extra.tecnica = { max_min_episodio: 7 }
    api.enviar_documento.mockResolvedValue({ nome: 'historia.md', caracteres: 10 })
    const { wrapper, push } = await abrir()
    await preencher_e_criar(wrapper)

    expect(api.criar_projeto.mock.calls[0][0]).toMatchObject({ max_min_episodio: 7 })
    expect(api.enviar_documento).toHaveBeenCalledWith('p9', arquivo)
    expect(api.criar_projeto.mock.invocationCallOrder[0]).toBeLessThan(api.enviar_documento.mock.invocationCallOrder[0])
    expect(api.enviar_documento.mock.invocationCallOrder[0]).toBeLessThan(api.gerar_enredo.mock.invocationCallOrder[0])
    expect(push).toHaveBeenCalledWith('/projetos/p9/roteiro')
    wrapper.unmount()
  })

  it('PDF com intervalo e modo', async () => {
    const arquivo = new File(['%PDF'], 'livro.pdf', { type: 'application/pdf' })
    extra.ideia = { documento: arquivo, pagina_inicio: '5', pagina_fim: '52', modo_documento: 'resumo', nivel_resumo: 'detalhado' }
    api.enviar_documento.mockResolvedValue({ nome: 'livro.pdf', caracteres: 10 })
    const { wrapper, push } = await abrir()
    await preencher_e_criar(wrapper)

    expect(api.criar_projeto.mock.calls[0][0]).toMatchObject({ modo_documento: 'resumo', nivel_resumo: 'detalhado' })
    expect(api.enviar_documento).toHaveBeenCalledWith('p9', arquivo, { pagina_inicio: '5', pagina_fim: '52' })
    expect(push).toHaveBeenCalledWith('/projetos/p9/roteiro')
    wrapper.unmount()
  })

  it('Padrão conforme o elenco: com semente "Uma voz por personagem"; sem semente "Um narrador"', async () => {
    const { wrapper } = await abrir()
    await wrapper.find('[data-testid="btn-continuar"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="campo-vozes"]').text()).toBe('Uma voz por personagem')

    await wrapper.find('[data-testid="btn-passo-anterior"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="remover-sementes"]').trigger('click')
    await wrapper.find('[data-testid="btn-continuar"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="campo-vozes"]').text()).toBe('Um narrador')
    wrapper.unmount()
  })

  it('Escolha do usuário prevalece: com semente, "Um narrador" vai como modo_voz narrado', async () => {
    const { wrapper } = await abrir()
    await wrapper.find('[data-testid="btn-continuar"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="escolher-narrador"]').trigger('click')
    await wrapper.find('[data-testid="btn-criar"]').trigger('click')
    await flushPromises()
    expect(api.criar_projeto.mock.calls[0][0]).toMatchObject({ modo_voz: 'narrado' })
    wrapper.unmount()
  })

  it('Documento recusado: mostra erro e sugestão e não gera enredo', async () => {
    extra.ideia = { documento: new File(['x'], 'vazio.txt') }
    const falha = Object.assign(new Error('Documento sem texto.'), { status: 422, sugestao: 'Envie um arquivo com texto.' })
    api.enviar_documento.mockRejectedValue(falha)
    const { wrapper, push } = await abrir()
    await preencher_e_criar(wrapper)

    const texto = wrapper.find('[data-testid="alerta-erro"]').text()
    expect(texto).toContain('Documento sem texto.')
    expect(texto).toContain('Envie um arquivo com texto.')
    expect(api.criar_personagem).not.toHaveBeenCalled()
    expect(api.gerar_enredo).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
