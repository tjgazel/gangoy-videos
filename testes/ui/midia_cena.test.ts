// episodio-editavel · 3.1 · mídia da cena no card de edição: vídeo/imagem, voz, selos e progresso.
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { criar_vuetify } from '../../frontend/src/vuetify'
import { useFilaStore, type JobFila } from '../../frontend/src/stores/fila'
import MidiaCena from '../../frontend/src/componentes/projeto/midia_cena.vue'
import { legenda_no_tempo } from '../../frontend/src/componentes/projeto/legenda'

const render_ok = {
  ordem: 2, imagem: true, imagem_atualizada_em: 111, video: true, video_url: '/api/midia/p1/cena_2/video.mp4?v=5',
  imagem_desatualizada: false, video_desatualizado: false,
}
const voz_ok = { ordem: 2, status: 'concluido', audio: true, atualizado_em: '2026-01-01T00:00:00.000Z', desatualizada: false }

function montar(extra: Record<string, unknown> = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const w = mount(MidiaCena, {
    props: {
      projeto_id: 'p1', ordem: 2, estado_render: render_ok, estado_voz: voz_ok, voz_usada: 'Ana', audio_exigido: true,
      ...extra,
    } as never,
    global: { plugins: [criar_vuetify(), pinia] },
  })
  return w
}
const id = (w: ReturnType<typeof montar>, t: string) => w.find(`[data-testid="${t}"]`)
const job = (referencia: string, status: JobFila['status'], mensagem: string | null = null): JobFila => ({
  id: `j-${referencia}`, nome: 'x', gpu: null, prioridade: 'interativo', status, mensagem, sugestao: null, referencia, progresso: 40,
})

const MediaProto = (globalThis as unknown as { HTMLMediaElement: { prototype: Record<string, () => unknown> } }).HTMLMediaElement.prototype

describe('midia_cena', () => {
  it('Card com tudo: vídeo com preload none e poster, áudio com o nome da voz', () => {
    const w = montar()
    const v = id(w, 'midia-video')
    expect(v.exists()).toBe(true)
    expect(v.attributes('preload')).toBe('none')
    expect(v.attributes('poster')).toContain('cena_2/imagem.png')
    expect(id(w, 'midia-imagem').exists()).toBe(false)
    const a = id(w, 'midia-audio')
    expect(a.find('audio').attributes('preload')).toBe('none')
    expect(a.text()).toContain('Ana')
    w.unmount()
  })

  it('Sem vídeo: mostra a imagem', () => {
    const w = montar({ estado_render: { ...render_ok, video: false, video_url: null } })
    expect(id(w, 'midia-video').exists()).toBe(false)
    expect(id(w, 'midia-imagem').attributes('src')).toContain('cena_2/imagem.png')
    w.unmount()
  })

  it('sem imagem e sem vídeo: espaço vazio', () => {
    const w = montar({ estado_render: { ...render_ok, video: false, video_url: null, imagem: false, imagem_atualizada_em: null } })
    expect(id(w, 'midia-vazio').text()).toContain('Sem imagem')
    w.unmount()
  })

  it('voz: "Sem fala" sem áudio exigido e "Sem voz" quando falta o áudio', () => {
    const a = montar({ audio_exigido: false, estado_voz: { ...voz_ok, audio: false } })
    expect(a.text()).toContain('Sem fala')
    a.unmount()
    const b = montar({ estado_voz: { ...voz_ok, audio: false } })
    expect(b.text()).toContain('Sem voz')
    expect(id(b, 'midia-audio').exists()).toBe(false)
    b.unmount()
  })

  it('selos de desatualizado', () => {
    const w = montar({
      estado_render: { ...render_ok, imagem_desatualizada: true, video_desatualizado: true },
      estado_voz: { ...voz_ok, desatualizada: true },
    })
    const t = w.text()
    expect(t).toContain('Voz desatualizada')
    expect(t).toContain('Imagem desatualizada')
    expect(t).toContain('Vídeo desatualizado')
    w.unmount()
  })

  it('job ativo na fila: "Gerando imagem" com progresso', async () => {
    const w = montar()
    useFilaStore().aplicar(job('imagem:p1:cena_2', 'executando') as never)
    await w.vm.$nextTick()
    expect(w.text()).toContain('Gerando imagem')
    expect(id(w, 'progresso-percentual').text()).toContain('40')
    w.unmount()
  })

  it('selo de erro com a mensagem do job com erro', async () => {
    const w = montar()
    useFilaStore().aplicar(job('voz:p1:cena_2', 'erro', 'TTS fora do ar') as never)
    await w.vm.$nextTick()
    expect(id(w, 'midia-erro').text()).toContain('Erro')
    expect(id(w, 'midia-erro').text()).toContain('TTS fora do ar')
    w.unmount()
  })

  describe('prévia com voz e legenda', () => {
    const legendas = [{ inicio: 0, fim: 4.5, texto: 'Primeira' }, { inicio: 4.5, fim: 9, texto: 'Segunda\nlinha' }]
    const previa = (extra: Record<string, unknown> = {}) => ({
      ordem: 2, duracao_s: 9, video_url: '/v.mp4', imagem_url: '/i.png', audio_url: '/a.wav', legendas, ...extra,
    })

    it('legenda_no_tempo escolhe pelo intervalo', () => {
      expect(legenda_no_tempo(legendas, 0)).toBe('Primeira')
      expect(legenda_no_tempo(legendas, 4.5)).toBe('Segunda\nlinha')
      expect(legenda_no_tempo(legendas, 9)).toBe('')
    })

    it('com a prévia, não mostra o áudio à parte nem os selos por tipo (o card tem o selo único)', () => {
      const w = montar({ previa: previa(), estado_render: { ...render_ok, imagem_desatualizada: true, video_desatualizado: true } })
      expect(w.find('[data-testid="midia-audio"]').exists()).toBe(false)
      expect(w.find('[data-testid="selo-imagem-desatualizada"]').exists()).toBe(false)
      expect(w.find('[data-testid="selo-video-desatualizado"]').exists()).toBe(false)
      w.unmount()
    })

    it('Legenda no tempo: em t=5 mostra a segunda', async () => {
      const w = montar({ previa: previa() })
      const a = w.find('audio[data-testid="previa-audio"]')
      Object.defineProperty(a.element, 'currentTime', { value: 5, configurable: true })
      await a.trigger('timeupdate')
      expect(id(w, 'legenda-cena').text()).toContain('Segunda')
      w.unmount()
    })

    it('play dá play no vídeo e no áudio', async () => {
      const play = vi.spyOn(MediaProto, 'play').mockResolvedValue(undefined)
      const pause = vi.spyOn(MediaProto, 'pause').mockImplementation(() => {})
      const w = montar({ previa: previa() })
      await id(w, 'play-cena').trigger('click')
      expect(play).toHaveBeenCalledTimes(2)
      await id(w, 'play-cena').trigger('click')
      expect(pause).toHaveBeenCalledTimes(2)
      w.unmount()
      play.mockRestore()
      pause.mockRestore()
    })

    it('sem áudio mostra a fala inteira', () => {
      const w = montar({ previa: previa({ audio_url: null, legendas: [] }), fala: 'Fala inteira da cena' })
      expect(id(w, 'legenda-cena').text()).toContain('Fala inteira da cena')
      expect(w.find('audio[data-testid="previa-audio"]').exists()).toBe(false)
      w.unmount()
    })
  })
})
