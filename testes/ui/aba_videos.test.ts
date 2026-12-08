// Aba Vídeos: só os episódios com vídeo final, com player, aviso, arquivos ao lado e links.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { criar_vuetify } from '../../frontend/src/vuetify'

const api = vi.hoisted(() => ({
  listar_episodios: vi.fn(),
  obter_montagem: vi.fn(),
  url_midia: (id: string, caminho: string) => `http://api/api/midia/${id}/${caminho}`,
}))
vi.mock('../../frontend/src/api', () => api)

import AbaVideos from '../../frontend/src/telas/projeto/aba_videos.vue'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'

const base = { concluido: true, memoria: null, momentos: [], duracao_s: 10, resumo: 'r', cenas: 3, estado: 'pronto' }
const ep = (numero: number, existe = true, desatualizado = false) => ({
  ...base, numero, titulo: `Ep ${numero}`, final: { existe, desatualizado },
})

type Janela = { gangoy?: unknown }
const janela = () => globalThis as unknown as { window: Janela }
afterEach(() => {
  delete janela().window.gangoy
})

async function montar_aba(episodios: object[]) {
  api.listar_episodios.mockReset().mockResolvedValue({ plano_aprovado: true, episodios })
  api.obter_montagem.mockReset().mockResolvedValue({ cenas: [], episodios: [], final: { caminho: 'D:\ws\p1\video_final.mp4' } })
  const pinia = createPinia()
  setActivePinia(pinia)
  useProjetoAtualStore().id = 'p1'
  const roteador = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p*', component: { template: '<div />' } }] })
  const wrapper = mount(AbaVideos, { global: { plugins: [criar_vuetify(), pinia, roteador] } })
  await flushPromises()
  return wrapper
}

describe('aba_videos', () => {
  it('dois_finais_um_desatualizado', async () => {
    const wrapper = await montar_aba([ep(1), ep(2, true, true), ep(3, false)])
    expect(wrapper.findAll('video')).toHaveLength(2)
    expect(wrapper.find('video').attributes('preload')).toBe('none')
    expect(wrapper.find('video').attributes('src')).toContain('video_final_ep1.mp4')
    expect(wrapper.text()).toContain('Episódio 1 · Ep 1')
    expect(wrapper.text()).not.toContain('Ep 3')
    const avisos = wrapper.findAll('[data-testid="aviso-desatualizado"]')
    expect(avisos).toHaveLength(1)
    expect(avisos[0].text()).toContain('Desatualizado: exporte de novo na tela do episódio')
    expect(wrapper.text()).toContain('Abrir episódio')
  })

  it('estado_vazio', async () => {
    const wrapper = await montar_aba([ep(1, false)])
    expect(wrapper.findAll('video')).toHaveLength(0)
    expect(wrapper.text()).toContain('Nenhum vídeo final ainda. O vídeo de cada episódio é exportado na tela do episódio.')
  })

  it('lista_os_tres_arquivos', async () => {
    const wrapper = await montar_aba([ep(1), ep(2)])
    const t = wrapper.text()
    expect(t).toContain('video_final_ep2.srt')
    expect(t).toContain('video_final_ep2.vtt')
    expect(t).toContain('video_final_ep2.m4a')
  })

  it('abrir_pasta_oculto_fora_do_electron', async () => {
    const wrapper = await montar_aba([ep(1)])
    expect(wrapper.text()).not.toContain('Abrir pasta')
  })

  it('abrir_pasta_visivel_no_electron', async () => {
    const abrir_pasta = vi.fn(async () => ({ ok: true }))
    janela().window.gangoy = { abrir_pasta }
    const wrapper = await montar_aba([ep(1)])
    expect(wrapper.text()).toContain('Abrir pasta')
  })
})
