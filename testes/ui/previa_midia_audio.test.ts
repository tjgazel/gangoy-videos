// voz-e-montagem-na-tela · 2.1 · previa_midia toca áudio (D4).
import { describe, expect, it } from 'vitest'
import previa_midia from '../../frontend/src/componentes/base/previa_midia.vue'
import { url_midia } from '../../frontend/src/api'
import { montar } from './montar'

describe('previa_midia (áudio)', () => {
  it('renderiza_audio_controls', () => {
    const wrapper = montar(previa_midia, {
      props: { projeto_id: 'p1', caminho: 'cena_1/audio.wav', atualizado_em: 7 },
    })
    const audio = wrapper.find('audio')
    expect(audio.exists()).toBe(true)
    expect(audio.attributes('controls')).toBeDefined()
    expect(audio.attributes('preload')).toBe('none')
    expect(audio.attributes('src')).toBe(url_midia('p1', 'cena_1/audio.wav', 7))
  })
})
