// Cabeçalho do episódio (tarefa 3.2): navegação entre episódios, resumo de passos e geração parcial.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

const api = vi.hoisted(() => ({
  gerar_pendente_episodio: vi.fn(async () => ({ jobs: [{ id: 'j1', referencia: 'midia:p1:1' }] })),
  gerar_episodio: vi.fn(async () => ({ jobs: [] })),
  completar_traducoes: vi.fn(async () => ({ jobs: [] })),
  obter_previa_episodio: vi.fn(async () => ({ cenas: [] })),
}))
vi.mock('../../frontend/src/api', () => api)
const fila = vi.hoisted(() => ({
  jobs: [] as Array<Record<string, unknown>>,
  aplicar: vi.fn(),
}))
vi.mock('../../frontend/src/stores/fila', () => ({
  useFilaStore: () => ({
    get jobs() {
      return fila.jobs
    },
    aplicar: fila.aplicar,
    observar: () => () => {},
  }),
}))
const projeto_atual = vi.hoisted(() => ({ id: 'p1', recarregar: vi.fn(), personagens_sem_voz: [] as string[] }))
vi.mock('../../frontend/src/stores/projeto_atual', () => ({ useProjetoAtualStore: () => projeto_atual }))

import CabecalhoEpisodio from '../../frontend/src/componentes/projeto/cabecalho_episodio.vue'

const episodio = (numero: number, extra: Record<string, unknown> = {}) => ({
  numero,
  titulo: `Título ${numero}`,
  resumo: 'Resumo do episódio',
  cenas: 3,
  duracao_s: 30,
  estado: 'pronto',
  momentos: ['Momento A'],
  concluido: false,
  memoria: null,
  final: { existe: false, desatualizado: false },
  ...extra,
})
const progresso = { cenas: 3, voz_prontas: 1, voz_total: 3, imagens_prontas: 2, videos_prontos: 0, total: 3 }

function montar_cab(ep: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return montar(CabecalhoEpisodio, {
    props: { projeto_id: 'p1', episodio: ep, total_episodios: 3, anterior_concluido: true, progresso, pesos_video_ok: true, ...extra },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  fila.jobs = []
  projeto_atual.personagens_sem_voz = []
})

describe('cabecalho_episodio', () => {
  it('Próximo episódio: a seta direita no 1 vai para /episodios/2', async () => {
    const w = montar_cab(episodio(1))
    const push = vi.spyOn(w.vm.$router, 'push').mockResolvedValue(undefined)
    await w.find('[data-testid="ep-seguinte"]').trigger('click')
    expect(push).toHaveBeenCalledWith('/projetos/p1/episodios/2')
  })

  it('seta anterior desabilitada no episódio 1', () => {
    const w = montar_cab(episodio(1))
    expect(w.find('[data-testid="ep-anterior"]').attributes('disabled')).toBeDefined()
  })

  it('Gerar só as vozes: abre Avançado, chama com ["voz"] e aplica os jobs na fila', async () => {
    const w = montar_cab(episodio(1))
    await w.find('[data-testid="avancado"]').trigger('click')
    await flushPromises()
    await w.find('[data-testid="gerar-vozes"]').trigger('click')
    await flushPromises()
    expect(api.gerar_pendente_episodio).toHaveBeenCalledWith('p1', 1, ['voz'])
    expect(fila.aplicar).toHaveBeenCalledWith({ id: 'j1', referencia: 'midia:p1:1' })
  })

  it('Gerar episódio inteiro: sem tipos; botões por tipo só dentro de Avançado', async () => {
    const w = montar_cab(episodio(1))
    expect(w.find('[data-testid="gerar-vozes"]').exists()).toBe(false)
    await w.find('[data-testid="gerar-episodio-inteiro"]').trigger('click')
    await flushPromises()
    expect(api.gerar_pendente_episodio).toHaveBeenCalledWith('p1', 1, undefined)
    expect(fila.aplicar).toHaveBeenCalledWith({ id: 'j1', referencia: 'midia:p1:1' })
  })

  it('Assistir episódio abre o player', async () => {
    const w = montar_cab(episodio(1))
    await w.find('[data-testid="assistir-episodio"]').trigger('click')
    await flushPromises()
    expect(api.obter_previa_episodio).toHaveBeenCalledWith('p1', 1)
    expect((globalThis as unknown as { document: { body: { querySelector(s: string): unknown } } }).document.body.querySelector('[data-testid="player-episodio"]')).not.toBeNull()
  })

  it('Anterior não concluído: Gerar este episódio desabilitado com o motivo', () => {
    const w = montar_cab(episodio(2, { cenas: 0, estado: 'pendente' }), { anterior_concluido: false })
    expect(w.find('[data-testid="gerar-este-episodio"]').attributes('disabled')).toBeDefined()
    expect(w.text()).toContain('Conclua o episódio 1 antes')
  })

  it('409 prompt_sem_ingles mostra o aviso sem inglês', async () => {
    api.gerar_pendente_episodio.mockRejectedValueOnce(Object.assign(new Error('Sem inglês'), { codigo: 'prompt_sem_ingles' }))
    const w = montar_cab(episodio(1))
    await w.find('[data-testid="avancado"]').trigger('click')
    await flushPromises()
    await w.find('[data-testid="gerar-imagens"]').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Completar as traduções')
  })

  it('Rui sem voz: aviso, e voz, vídeo e episódio inteiro desativados com o motivo; imagens ativo', async () => {
    projeto_atual.personagens_sem_voz = ['Rui']
    const w = montar_cab(episodio(1))
    expect(w.find('[data-testid="aviso-sem-voz"]').text()).toContain('Falta voz para: Rui.')
    expect(w.find('[data-testid="gerar-episodio-inteiro"]').attributes('disabled')).toBeDefined()
    await w.find('[data-testid="avancado"]').trigger('click')
    await flushPromises()
    for (const id of ['gerar-vozes', 'gerar-videos']) {
      expect(w.find(`[data-testid="${id}"]`).attributes('disabled'), id).toBeDefined()
    }
    expect(w.find('[data-testid="gerar-imagens"]').attributes('disabled')).toBeUndefined()
    expect(w.html()).toContain('title="Falta voz para: Rui"')
  })

  it('sem pendência de voz: sem aviso e botões ativos', async () => {
    const w = montar_cab(episodio(1))
    expect(w.find('[data-testid="aviso-sem-voz"]').exists()).toBe(false)
    expect(w.find('[data-testid="gerar-episodio-inteiro"]').attributes('disabled')).toBeUndefined()
  })
})
