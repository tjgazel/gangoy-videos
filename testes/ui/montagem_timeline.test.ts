// voz-e-montagem-na-tela · 6.1 · timeline horizontal dos clipes da etapa Montagem.
import { describe, expect, it } from 'vitest'
import { montar } from './montar'
import MontagemTimeline from '../../frontend/src/componentes/montagem/montagem_timeline.vue'

const cenas = [
  { ordem: 1, video: true, duracao_s: 4, audio: true, audio_exigido: true, miniatura: '/api/midia/p1/cena_1/imagem.png' },
  { ordem: 2, video: true, duracao_s: 5.25, audio: false, audio_exigido: true, miniatura: null },
  { ordem: 3, video: false, duracao_s: null, audio: true, audio_exigido: true, miniatura: null },
]

function montar_timeline() {
  return montar(MontagemTimeline, { props: { cenas } })
}

describe('montagem_timeline', () => {
  it('timeline_em_ordem_com_duracao', () => {
    const wrapper = montar_timeline()
    const itens = wrapper.findAll('[role="listitem"]')
    expect(itens).toHaveLength(3)
    expect(itens[0].text()).toContain('Cena 1')
    expect(itens[0].text()).toContain('4,0 s')
    expect(itens[1].text()).toContain('Cena 2')
    expect(itens[1].text()).toContain('5,3 s')
    expect(itens[2].text()).toContain('Cena 3')
  })

  it('indicador_audio_ausente_na_cena_2', () => {
    const wrapper = montar_timeline()
    expect(wrapper.find('[data-testid="clipe-1"] [data-testid="audio-ok"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="clipe-2"] [data-testid="audio-ausente"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="clipe-2"] [data-testid="audio-ok"]').exists()).toBe(false)
  })

  it('cena_sem_clipe_marcada_faltante', () => {
    const wrapper = montar_timeline()
    expect(wrapper.find('[data-testid="clipe-3"] [data-testid="clipe-faltante"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="clipe-3"]').text()).toContain('Sem clipe')
    expect(wrapper.find('[data-testid="clipe-1"] [data-testid="clipe-faltante"]').exists()).toBe(false)
  })

  it('aria_label_no_indicador', () => {
    const wrapper = montar_timeline()
    expect(wrapper.find('[data-testid="clipe-1"] [data-testid="audio-ok"]').attributes('aria-label')).toBe('Cena 1 com áudio')
    expect(wrapper.find('[data-testid="clipe-2"] [data-testid="audio-ausente"]').attributes('aria-label')).toBe('Cena 2 sem áudio')
  })

  describe('Grupos na linha do tempo', () => {
    const cinco = [1, 2, 3, 4, 5].map((ordem) => ({
      ordem, video: true, duracao_s: 4, audio: true, audio_exigido: true, miniatura: null,
    }))
    const ep = (numero: number, titulo: string, n: number) => ({
      numero, titulo, cenas: n, duracao_s: n * 4, final: { url: '', existe: false, desatualizado: false },
    })

    it('com dois episódios mostra um grupo por episódio, em ordem, com cabeçalho', () => {
      const wrapper = montar(MontagemTimeline, {
        props: { cenas: cinco, episodios: [ep(1, 'Começo', 3), ep(2, 'Fim', 2)] },
      })
      const grupos = wrapper.findAll('[data-testid="grupo-timeline"]')
      expect(grupos).toHaveLength(2)
      const cab = wrapper.findAll('[data-testid="cabecalho-timeline"]')
      expect(cab[0].text()).toBe('Episódio 1 · Começo')
      expect(cab[1].text()).toBe('Episódio 2 · Fim')
      expect(grupos[0].findAll('[role="listitem"]')).toHaveLength(3)
      expect(grupos[1].findAll('[role="listitem"]')).toHaveLength(2)
      expect(grupos[1].find('[data-testid="clipe-4"]').exists()).toBe(true)
    })

    it('com um episódio só não tem cabeçalho e lista como antes', () => {
      const wrapper = montar(MontagemTimeline, { props: { cenas: cinco, episodios: [ep(1, 'Único', 5)] } })
      expect(wrapper.find('[data-testid="cabecalho-timeline"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="grupo-timeline"]').exists()).toBe(false)
      expect(wrapper.findAll('[role="listitem"]')).toHaveLength(5)
    })
  })

  it('a miniatura leva o token de sessão na query (img não manda header)', () => {
    ;(globalThis as unknown as { window: { gangoy?: { token?: string } } }).window.gangoy = { token: 'tok123' }
    try {
      const wrapper = montar(MontagemTimeline, { props: { cenas } })
      const src = wrapper.find('img').attributes('src') ?? ''
      expect(src).toContain('/api/midia/p1/cena_1/imagem.png')
      expect(src).toContain('t=tok123')
      wrapper.unmount()
    } finally {
      delete (globalThis as unknown as { window: { gangoy?: unknown } }).window.gangoy
    }
  })
})
