// imagem-real-por-cena · 2.4 · previa_midia: placeholder, imagem, vídeo, áudio, erro e versão por atualizado_em.
import { describe, expect, it } from 'vitest'
import previa_midia from '../../frontend/src/componentes/base/previa_midia.vue'
import { url_midia } from '../../frontend/src/api'
import { API_BASE } from '../../frontend/src/config'
import { montar } from './montar'

describe('previa_midia', () => {
  it('sem caminho mostra o placeholder', () => {
    const wrapper = montar(previa_midia, { props: { projeto_id: 'p1', caminho: null } })
    expect(wrapper.find('[data-testid="previa-placeholder"]').exists()).toBe(true)
    expect(wrapper.find('img, video, audio').exists()).toBe(false)
  })

  it('.png com atualizado_em vira <img> com a URL versionada vinda de api.url_midia()', () => {
    const wrapper = montar(previa_midia, {
      props: { projeto_id: 'p1', caminho: 'cena_1/imagem.png', atualizado_em: 5 },
    })
    const img = wrapper.find('img')
    expect(img.attributes('src')).toBe(`${API_BASE}/api/midia/p1/cena_1/imagem.png?v=5`)
    expect(img.attributes('src')).toBe(url_midia('p1', 'cena_1/imagem.png', 5))
  })

  it('.mp4 vira <video controls> e .wav vira <audio controls>', () => {
    const video = montar(previa_midia, { props: { projeto_id: 'p1', caminho: 'cena_1/video.mp4' } })
    expect(video.find('video').attributes('controls')).toBeDefined()
    expect(video.find('video').attributes('src')).toBe(`${API_BASE}/api/midia/p1/cena_1/video.mp4`)
    const audio = montar(previa_midia, { props: { projeto_id: 'p1', caminho: 'cena_1/voz.wav' } })
    expect(audio.find('audio').attributes('controls')).toBeDefined()
  })

  it('evento error mostra o texto de falha e o placeholder sai', async () => {
    const wrapper = montar(previa_midia, { props: { projeto_id: 'p1', caminho: 'cena_1/imagem.png' } })
    await wrapper.find('img').trigger('error')
    expect(wrapper.text()).toContain('Não foi possível carregar a mídia')
    expect(wrapper.find('img').exists()).toBe(false)
  })

  it('mudar atualizado_em muda o src e limpa o erro', async () => {
    const wrapper = montar(previa_midia, {
      props: { projeto_id: 'p1', caminho: 'cena_1/imagem.png', atualizado_em: 1 },
    })
    await wrapper.find('img').trigger('error')
    await wrapper.setProps({ atualizado_em: 2 })
    expect(wrapper.find('img').attributes('src')).toContain('?v=2')
  })

  it('url_midia codifica cada segmento mas preserva as barras', () => {
    expect(url_midia('a b', 'cena_1/vídeo final.mp4')).toBe(
      `${API_BASE}/api/midia/a%20b/cena_1/v%C3%ADdeo%20final.mp4`,
    )
  })
})
