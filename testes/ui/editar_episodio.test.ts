// Página única do episódio (4.3 / 3.5): cabeçalho, grade de cenas, dados e vídeo final.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { criar_vuetify } from '../../frontend/src/vuetify'

const api = vi.hoisted(() => ({
  listar_episodios: vi.fn(),
  custo_voz: vi.fn(async () => null),
  listar_pacotes_movimento: vi.fn().mockResolvedValue([]),
  gerar_episodio: vi.fn(),
  concluir_episodio: vi.fn(),
  reabrir_episodio: vi.fn(),
  obter_montagem: vi.fn().mockResolvedValue({ episodios: [], cenas: [], final: { presente: false } }),
  exportar_mp4: vi.fn(),
  ErroApi: class ErroApi extends Error {},
  listar_vozes: vi.fn().mockResolvedValue([]),
  uso_vozes: vi.fn().mockResolvedValue([]),
  atualizar_projeto: vi.fn(),
  atualizar_voz_personagem: vi.fn(),
  obter_estado_voz: vi.fn(),
  obter_estado_render: vi.fn(),
  editar_cena: vi.fn(),
  gerar_voz_cena: vi.fn(),
  renderizar_cena: vi.fn(),
  gerar_video_cena: vi.fn(),
  gerar_pendente_episodio: vi.fn(),
  obter_previa_episodio: vi.fn(),
  completar_traducoes: vi.fn().mockResolvedValue({ jobs: [] }),
  url_midia: vi.fn((id: string, c: string) => `/midia/${id}/${c}`),
}))
vi.mock('../../frontend/src/api', () => api)
const rota = await vi.hoisted(async () => {
  const { reactive } = await import('vue')
  return reactive({ params: { id: 'p1', n: '1' } })
})
vi.mock('vue-router', () => {
  return { useRoute: () => rota, useRouter: () => ({ push: vi.fn() }) }
})

import EditarEpisodio from '../../frontend/src/telas/projeto/editar_episodio.vue'
import CardCenaEdicao from '../../frontend/src/componentes/projeto/card_cena_edicao.vue'
import CabecalhoEpisodio from '../../frontend/src/componentes/projeto/cabecalho_episodio.vue'
import DadosEpisodio from '../../frontend/src/componentes/projeto/dados_episodio.vue'
import FinalEpisodio from '../../frontend/src/componentes/projeto/final_episodio.vue'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'

const cena = (ordem: number, episodio: number, texto_fala: string | null, falante = 'narrador') => ({
  ordem, episodio, texto_fala, falante, prompt_visual: `visual ${ordem}`, descricao: `d${ordem}`, duracao_s: 4, seed: 1,
})
const voz_cena = (ordem: number, audio: boolean, desatualizada = false) => ({ ordem, status: null, audio, atualizado_em: null, desatualizada })
const render_cena = (ordem: number, imagem: boolean, video: boolean) => ({
  ordem, imagem, imagem_atualizada_em: imagem ? 1 : null, video, video_url: video ? 'x?v=1' : null,
  imagem_desatualizada: false, video_desatualizado: false,
})

const previa = (ordem: number) => ({ ordem, duracao_s: 4, video_url: null, imagem_url: null, audio_url: null, legendas: [] })

type OpcoesTela = {
  modo_voz?: string
  vozes?: unknown[]
  cenas?: unknown[]
  personagens?: unknown[]
  modo_video?: string
}

async function montar_tela(opcoes: OpcoesTela = {}) {
  api.listar_vozes.mockResolvedValue(opcoes.vozes ?? [])
  api.listar_episodios.mockResolvedValue({
    plano_aprovado: true,
    episodios: [
      { numero: 1, titulo: 'Começo', resumo: '', cenas: 3, duracao_s: 12, estado: 'pronto', concluido: false, final: { existe: false, desatualizado: false } },
      { numero: 2, titulo: 'Fim', resumo: '', cenas: 1, duracao_s: 4, estado: 'pronto', concluido: false, final: { existe: false, desatualizado: false } },
    ],
  })
  // Cena 2: voz desatualizada. Cena 3: imagem pendente. Cena 1 pronta; cena 4 é do episódio 2.
  api.obter_estado_voz.mockResolvedValue({ alias: 'p1', cenas: [voz_cena(1, true), voz_cena(2, true, true), voz_cena(3, true), voz_cena(4, false)] })
  api.obter_estado_render.mockResolvedValue({
    alias: 'p1',
    cenas: [render_cena(1, true, true), render_cena(2, true, true), render_cena(3, false, true), render_cena(4, false, false)],
    final: { presente: false, caminho: null, tamanho_bytes: null },
  })
  api.obter_previa_episodio.mockImplementation(async (_id: string, n: number) => ({
    cenas: n === 1 ? [previa(1), previa(2), previa(3)] : [previa(4)],
  }))
  rota.params.n = '1'
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useProjetoAtualStore()
  store.id = 'p1'
  store.projeto = { id: 'p1', titulo: 'Lenda', modo_voz: opcoes.modo_voz, modo_video: opcoes.modo_video } as never
  store.cenas = (opcoes.cenas ?? [cena(1, 1, 'Olá'), cena(2, 1, 'Fala antiga'), cena(3, 1, 'Fim'), cena(4, 2, 'Outro')]) as never
  store.personagens = (opcoes.personagens ?? [{ id: 'a', nome: 'Rei' }]) as never
  store.recarregar = vi.fn().mockResolvedValue(undefined)
  const wrapper = mount(EditarEpisodio, { global: { plugins: [criar_vuetify(), pinia] } })
  await flushPromises()
  return wrapper
}

describe('editar_episodio', () => {
  it('ordem das seções: cabeçalho, grade de cenas, dados e vídeo final', async () => {
    const wrapper = await montar_tela()
    const html = wrapper.html()
    const pos = (t: string) => html.indexOf(`data-testid="${t}"`)
    expect(wrapper.findComponent(CabecalhoEpisodio).exists()).toBe(true)
    expect(wrapper.findComponent(DadosEpisodio).exists()).toBe(true)
    expect(wrapper.findComponent(FinalEpisodio).exists()).toBe(true)
    const [cab, grade, dados, final] = ['cabecalho-episodio', 'grade-cenas', 'dados-episodio', 'final-episodio'].map(pos)
    expect(cab).toBeGreaterThan(-1)
    expect(cab).toBeLessThan(grade)
    expect(grade).toBeLessThan(dados)
    expect(dados).toBeLessThan(final)
    expect(wrapper.find('[data-testid="voltar-roteiro"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('um card por cena do episódio, com a mídia da cena', async () => {
    const wrapper = await montar_tela()
    const cards = wrapper.findAllComponents(CardCenaEdicao) as unknown as { props: (k: string) => unknown }[]
    expect(cards).toHaveLength(3)
    expect(wrapper.find('[data-testid="card-cena-4"]').exists()).toBe(false)
    expect(cards[1].props('estado_voz_cena')).toMatchObject({ ordem: 2, desatualizada: true })
    expect(cards[2].props('estado_render_cena')).toMatchObject({ ordem: 3, imagem: false })
    expect(cards[0].props('audio_exigido')).toBe(true)
    wrapper.unmount()
  })

  it('a voz usada aparece pelo nome amigável, não pelo id', async () => {
    api.uso_vozes.mockResolvedValue([{ dono: 'narrador', nome: 'Narrador', voz: 'pm_alex' }])
    const wrapper = await montar_tela({ vozes: [{ id: 'pm_alex', nome: 'Pm Alex' }] })
    const cards = wrapper.findAllComponents(CardCenaEdicao) as unknown as { props: (k: string) => unknown }[]
    expect(cards[0].props('voz_usada')).toBe('Pm Alex')
    api.uso_vozes.mockResolvedValue([])
    wrapper.unmount()
  })

  it('trocar o :n recarrega as cenas do outro episódio', async () => {
    const wrapper = await montar_tela()
    expect(wrapper.findAllComponents(CardCenaEdicao)).toHaveLength(3)
    const antes = api.listar_episodios.mock.calls.length
    rota.params.n = '2'
    await flushPromises()
    expect(api.listar_episodios.mock.calls.length).toBeGreaterThan(antes)
    const cards = wrapper.findAllComponents(CardCenaEdicao) as unknown as { props: (k: string) => unknown }[]
    expect(cards).toHaveLength(1)
    expect(cards[0].props('cena')).toMatchObject({ ordem: 4 })
    wrapper.unmount()
  })

  it('salvar um card chama a edição da cena e gerar chama a geração por cena', async () => {
    api.editar_cena.mockResolvedValue({})
    api.gerar_voz_cena.mockResolvedValue({ jobs: [] })
    const wrapper = await montar_tela()
    const card = wrapper.findAllComponents(CardCenaEdicao)[1]
    card.vm.$emit('salvar', { texto_fala: 'Fala nova' })
    await flushPromises()
    expect(api.editar_cena).toHaveBeenCalledWith('p1', 2, { texto_fala: 'Fala nova' })
    card.vm.$emit('gerar', 'voz')
    await flushPromises()
    expect(api.gerar_voz_cena).toHaveBeenCalledWith('p1', 2)
    wrapper.unmount()
  })

  it('Gerar o pendente (cabeçalho) sem prompt em inglês: mostra "Completar as traduções"', async () => {
    const erro = Object.assign(new Error('Prompt sem tradução para o inglês.'), { codigo: 'prompt_sem_ingles' })
    api.gerar_pendente_episodio.mockRejectedValue(erro)
    const wrapper = await montar_tela()
    await wrapper.find('[data-testid="avancado"]').trigger('click')
    await flushPromises()
    const btn = wrapper.find('[data-testid="gerar-imagens"]')
    expect(btn.exists()).toBe(true)
    await btn.trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="aviso-sem-ingles"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('carrega a prévia do episódio e repassa a de cada ordem aos cards', async () => {
    const wrapper = await montar_tela()
    expect(api.obter_previa_episodio).toHaveBeenCalledWith('p1', 1)
    const cards = wrapper.findAllComponents(CardCenaEdicao) as unknown as { props: (k: string) => unknown }[]
    expect(cards[1].props('previa')).toMatchObject({ ordem: 2 })
    rota.params.n = '2'
    await flushPromises()
    expect(api.obter_previa_episodio).toHaveBeenCalledWith('p1', 2)
    wrapper.unmount()
  })

  it('a faixa de duração 3–12 chega ao card num projeto ken_burns', async () => {
    const wrapper = await montar_tela({ modo_video: 'ken_burns' })
    const card = wrapper.findAllComponents(CardCenaEdicao)[0] as unknown as { props: (k: string) => unknown }
    expect(card.props('duracao_min')).toBe(3)
    expect(card.props('duracao_max')).toBe(12)
    wrapper.unmount()
  })

  it('"Assistir episódio" abre o player num diálogo', async () => {
    const wrapper = await montar_tela()
    await wrapper.find('[data-testid="assistir-episodio"]').trigger('click')
    await flushPromises()
    const doc = (globalThis as unknown as { document: { body: { querySelector: (q: string) => unknown } } }).document
    expect(doc.body.querySelector('[data-testid="player-episodio"]')).not.toBeNull()
    wrapper.unmount()
  })
})
