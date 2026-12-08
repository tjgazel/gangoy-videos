// Aba Episódios (tarefa 4.1): monta o kanban com os dados do store, abre o episódio e recarrega ao fim do job.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { criar_vuetify } from '../../frontend/src/vuetify'

const api = vi.hoisted(() => ({
  listar_episodios: vi.fn(),
  obter_projeto: vi.fn(),
  listar_cenas: vi.fn(),
  listar_personagens: vi.fn(),
  obter_pipeline: vi.fn(),
  obter_estado_render: vi.fn(),
  obter_estado_voz: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)
const push = vi.hoisted(() => vi.fn())
vi.mock('vue-router', () => ({
  onBeforeRouteLeave: vi.fn(),
  useRouter: () => ({ push }),
  useRoute: () => ({ params: { id: 'p1' } }),
}))

import AbaEpisodios from '../../frontend/src/telas/projeto/aba_episodios.vue'
import LayoutProjeto from '../../frontend/src/telas/projeto/layout_projeto.vue'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'
import { useFilaStore } from '../../frontend/src/stores/fila'

const base = { resumo: 'r', duracao_s: 10, momentos: ['a'], concluido: false, memoria: null, final: { existe: false, desatualizado: false } }
const ep1 = { ...base, numero: 1, titulo: 'Ep 1', cenas: 1, estado: 'pronto' }
const ep2 = { ...base, numero: 2, titulo: 'Ep 2', cenas: 0, estado: 'pendente' }
const cena = { id: 1, ordem: 1, episodio: 1, descricao: 'Cena', texto_fala: 'Oi', duracao_s: 5 }

function job(status: string, extra: object = {}) {
  return {
    id: 'j1', nome: 'gerar_enredo', gpu: null, prioridade: 'interativo', status, mensagem: null, sugestao: null,
    referencia: 'enredo:p1:ep_2', progresso: 0, etapa: null, cancelado_em: null, criado_em: 1, ...extra,
  }
}

async function montar() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useProjetoAtualStore()
  store.id = 'p1'
  store.projeto = { id: 'p1', titulo: 'Lenda' } as never
  store.episodios = [ep1, ep2] as never
  store.cenas = [cena] as never
  store.estado_render = { cenas: [{ ordem: 1, imagem: false, video: false }] } as never
  store.estado_voz = { cenas: [{ ordem: 1, audio: true, desatualizada: false }] } as never
  const recarregar = vi.spyOn(store, 'recarregar').mockResolvedValue()
  const fila = useFilaStore()
  // Os observadores só disparam pelo SSE; captura o callback para chamá-lo no teste.
  let observador: (job: unknown, anterior: string | null) => void = () => {}
  vi.spyOn(fila, 'observar').mockImplementation((fn) => {
    observador = fn as typeof observador
    return () => {}
  })
  const wrapper = mount(AbaEpisodios, { global: { plugins: [criar_vuetify(), pinia] } })
  await flushPromises()
  return { wrapper, store, fila, recarregar, notificar: (j: unknown, a: string | null) => observador(j, a) }
}

describe('aba_episodios', () => {
  it('monta o kanban: ep 1 em Mídia, ep 2 em Planejado', async () => {
    const { wrapper } = await montar()
    expect(wrapper.find('[data-testid="coluna-midia"]').text()).toContain('Ep 1')
    expect(wrapper.find('[data-testid="coluna-planejado"]').text()).toContain('Ep 2')
    wrapper.unmount()
  })

  it('clicar no card navega para o episódio', async () => {
    const { wrapper } = await montar()
    await wrapper.find('[data-testid="coluna-midia"] .v-card, [data-testid="coluna-midia"] [role="button"]').trigger('click')
    expect(push).toHaveBeenCalledWith('/projetos/p1/episodios/1')
    wrapper.unmount()
  })

  it('job de cenas executando deixa o ep em Cenas; ao terminar recarrega o store', async () => {
    const { wrapper, fila, recarregar, notificar } = await montar()
    fila.jobs = [job('executando') as never]
    await nextTick()
    expect(wrapper.find('[data-testid="coluna-cenas"]').text()).toContain('Ep 2')
    fila.jobs = [job('concluido') as never]
    notificar(job('concluido'), 'executando')
    await flushPromises()
    expect(recarregar).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('job com erro mostra a mensagem no card do episódio', async () => {
    const { wrapper, fila } = await montar()
    fila.jobs = [job('erro', { mensagem: 'Falhou o modelo' }) as never]
    await flushPromises()
    expect(wrapper.find('[data-testid="coluna-planejado"]').text()).toContain('Falhou o modelo')
    wrapper.unmount()
  })
})

describe('layout_projeto: resumo', () => {
  it('mostra "N episódios" e, com documento, "Documento · N episódios · até M min"', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    api.obter_pipeline.mockResolvedValue({ etapas: [] })
    api.listar_cenas.mockResolvedValue([])
    api.listar_personagens.mockResolvedValue([])
    api.listar_episodios.mockResolvedValue({ plano_aprovado: true, episodios: [ep1, ep2] })
    api.obter_projeto.mockResolvedValue({ id: 'p1', titulo: 'Lenda', modo_voz: 'narrado', max_min_episodio: 8, documento_nome: null })
    const stubs = { 'router-view': true, 'v-tabs': true, 'v-tab': true }
    const w = mount(LayoutProjeto, { global: { plugins: [criar_vuetify(), pinia], stubs } })
    await flushPromises()
    expect(w.get('[data-testid="resumo-projeto"]').text()).toContain('2 episódios')
    w.unmount()

    api.obter_projeto.mockResolvedValue({ id: 'p1', titulo: 'Lenda', modo_voz: 'narrado', max_min_episodio: 8, documento_nome: 'livro.pdf' })
    const pinia2 = createPinia()
    setActivePinia(pinia2)
    const w2 = mount(LayoutProjeto, { global: { plugins: [criar_vuetify(), pinia2], stubs } })
    await flushPromises()
    expect(w2.get('[data-testid="resumo-projeto"]').text()).toBe('Documento · 2 episódios · até 8 min')
    w2.unmount()
  })
})
