// Player do episódio (tarefa 2.6): toca as cenas em sequência; cena sem mídia vira tela escura pela duração.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

const api = vi.hoisted(() => ({
  obter_previa_episodio: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)

import PlayerEpisodio from '../../frontend/src/componentes/projeto/player_episodio.vue'

const cena = (ordem: number, extra: Record<string, unknown> = {}) => ({
  ordem,
  duracao_s: 2,
  video_url: null,
  imagem_url: `http://x/img${ordem}.png`,
  audio_url: `http://x/a${ordem}.wav`,
  legendas: [{ inicio: 0, fim: 5, texto: `Fala ${ordem}` }],
  ...extra,
})

const Midia = (globalThis as unknown as { HTMLMediaElement: { prototype: object } }).HTMLMediaElement

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Midia.prototype as { play: () => Promise<void> }, 'play').mockImplementation(() => Promise.resolve())
  vi.spyOn(Midia.prototype as { pause: () => void }, 'pause').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('player_episodio', () => {
  it('Sequência com cena faltando: 1 → "Cena 2 ainda não gerada" → 3', async () => {
    api.obter_previa_episodio.mockResolvedValue({
      cenas: [cena(1), cena(2, { imagem_url: null, audio_url: null, legendas: [] }), cena(3)],
    })
    const w = montar(PlayerEpisodio, { props: { projeto_id: 'p1', n: 1 } })
    await flushPromises()
    expect(api.obter_previa_episodio).toHaveBeenCalledWith('p1', 1)
    expect(w.text()).toContain('Cena 1 de 3')
    await w.find('[data-testid="player-audio"]').trigger('ended')
    await flushPromises()
    expect(w.text()).toContain('Cena 2 ainda não gerada')
    vi.advanceTimersByTime(2000)
    await flushPromises()
    expect(w.text()).toContain('Cena 3 de 3')
  })

  it('ao abrir, já toca a voz da cena 1 (o áudio existe quando o play é chamado)', async () => {
    const tocados: string[] = []
    vi.spyOn(Midia.prototype as { play: () => Promise<void> }, 'play').mockImplementation(function (this: { getAttribute(n: string): string | null }) {
      tocados.push(this.getAttribute('src') ?? '')
      return Promise.resolve()
    })
    api.obter_previa_episodio.mockResolvedValue({ cenas: [cena(1), cena(2)] })
    const w = montar(PlayerEpisodio, { props: { projeto_id: 'p1', n: 1 } })
    await flushPromises()
    expect(tocados).toContain('http://x/a1.wav')
    w.unmount()
  })

  it('play recusado pelo navegador: o botão volta a "Tocar"', async () => {
    vi.spyOn(Midia.prototype as { play: () => Promise<void> }, 'play').mockImplementation(() => Promise.reject(new Error('NotAllowedError')))
    api.obter_previa_episodio.mockResolvedValue({ cenas: [cena(1), cena(2)] })
    const w = montar(PlayerEpisodio, { props: { projeto_id: 'p1', n: 1 } })
    await flushPromises()
    expect(w.find('[aria-label="Tocar"]').exists()).toBe(true)
    w.unmount()
  })

  it('botões seguinte e anterior; fechar emite fechar', async () => {
    api.obter_previa_episodio.mockResolvedValue({ cenas: [cena(1), cena(2)] })
    const w = montar(PlayerEpisodio, { props: { projeto_id: 'p1', n: 1 } })
    await flushPromises()
    await w.find('[data-testid="player-seguinte"]').trigger('click')
    expect(w.text()).toContain('Cena 2 de 2')
    await w.find('[data-testid="player-anterior"]').trigger('click')
    expect(w.text()).toContain('Cena 1 de 2')
    await w.find('[data-testid="player-fechar"]').trigger('click')
    expect(w.emitted('fechar')).toBeTruthy()
  })
})
