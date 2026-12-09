// estudar-referencias · 4.1 · Tela Referências (spec estudo-referencias — "Tela Referências",
// cenário "Estudar pela tela"): cadastro pelo link, seleção editável, Estudar em ordem e erros.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { defineComponent, h, type Component } from 'vue'
import { VApp } from 'vuetify/components'
import { montar } from './montar'
import type { Referencia, VideoReferencia } from '../../compartilhado/contratos/referencias'

const api = vi.hoisted(() => ({
  listar_referencias: vi.fn(),
  obter_referencia: vi.fn(),
  cadastrar_referencia: vi.fn(),
  enviar_arquivo_referencia: vi.fn(),
  definir_selecao_referencia: vi.fn(),
  estudar_referencia: vi.fn(),
  excluir_referencia: vi.fn(),
  obter_tema: vi.fn(async () => 'escuro'),
  definir_tema: vi.fn(),
  listar_jobs: vi.fn(async () => []),
}))
vi.mock('../../frontend/src/api', () => {
  class ErroApi extends Error {
    status?: number
    sugestao?: string
  }
  return { ...api, ErroApi }
})

import Referencias from '../../frontend/src/telas/referencias.vue'
import RailApp from '../../frontend/src/componentes/rail_app.vue'

function video(n: number, selecionado: boolean): VideoReferencia {
  return {
    id: `v${n}`,
    referencia_id: 'r1',
    video_id: `yt${n}`,
    titulo: `Vídeo ${n}`,
    duracao_s: 65 + n,
    views: 1000 * n,
    publicado_em: '2026-01-02T00:00:00Z',
    selecionado,
    estado: 'pendente',
    erro: null,
    ficha: null,
    atualizada_em: 0,
  }
}

function referencia(videos: VideoReferencia[], estado: Referencia['estado'] = 'pronta'): Referencia {
  return {
    id: 'r1',
    tipo: 'canal',
    url: 'https://www.youtube.com/@canal',
    nome: 'Canal Dark',
    idioma: 'pt',
    estado,
    erro: null,
    ficha_canal: null,
    criada_em: 0,
    atualizada_em: 0,
    videos,
  }
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  api.listar_referencias.mockResolvedValue([])
  localStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('referencias', () => {
  it('vídeo sem data aparece como anterior ao mais antigo datado', async () => {
    const sem_data = { ...video(3, false), publicado_em: null }
    const antigo = { ...video(2, false), publicado_em: '2022-11-04T12:00:00Z' }
    const ref = referencia([video(1, true), antigo, sem_data])
    api.listar_referencias.mockResolvedValue([ref])
    api.obter_referencia.mockResolvedValue(ref)
    const wrapper = montar(Referencias)
    await flushPromises()
    expect(wrapper.text()).toContain('antes de 04/11/2022')
    wrapper.unmount()
  })

  it('reabre a referência que estava aberta depois de recarregar', async () => {
    const r1 = referencia([video(1, true)])
    const r2 = { ...referencia([video(2, true)]), id: 'r2', nome: 'Outro Canal' }
    api.listar_referencias.mockResolvedValue([r1, r2])
    api.obter_referencia.mockImplementation(async (id: string) => (id === 'r2' ? r2 : r1))
    const primeira = montar(Referencias)
    await flushPromises()
    expect(primeira.find('[data-testid="detalhe-referencia"]').exists()).toBe(false)
    await primeira.findAll('[data-testid="abrir-referencia"]')[1].trigger('click')
    await flushPromises()
    primeira.unmount()

    const segunda = montar(Referencias)
    await flushPromises()
    expect(segunda.find('[data-testid="detalhe-referencia"]').text()).toContain('Vídeo 2')
    segunda.unmount()
  })

  it('Estudar pela tela: cadastra o link, ajusta a seleção e chama seleção e estudo em ordem', async () => {
    const ref = referencia([video(1, true), video(2, true), video(3, false)])
    api.cadastrar_referencia.mockResolvedValue(ref)
    api.obter_referencia.mockResolvedValue(ref)
    api.definir_selecao_referencia.mockResolvedValue(ref)
    api.estudar_referencia.mockResolvedValue({ jobs: 2 })
    const wrapper = montar(Referencias)
    await flushPromises()

    await wrapper.find('[data-testid="campo-link-referencia"] input').setValue('https://www.youtube.com/@canal')
    await wrapper.find('[data-testid="btn-adicionar-referencia"]').trigger('click')
    await flushPromises()
    expect(api.cadastrar_referencia).toHaveBeenCalledWith('https://www.youtube.com/@canal')

    const linha = wrapper.find('[data-testid="linha-referencia"]')
    expect(linha.text()).toContain('Canal Dark')
    expect(linha.text()).toContain('0 de 2 estudados · 3 vídeos')
    await flushPromises()

    const caixas = wrapper.findAll('[data-testid="selecao-video"] input')
    expect(caixas).toHaveLength(3)
    expect(wrapper.text()).toContain('01:06')
    await caixas[0].setValue(false) // desmarca o 1
    await caixas[2].setValue(true) // marca o 3
    expect(wrapper.text()).toContain('2 de 1–10')

    await wrapper.find('[data-testid="btn-estudar-referencia"]').trigger('click')
    await flushPromises()
    expect(api.definir_selecao_referencia).toHaveBeenCalledWith('r1', ['yt2', 'yt3'])
    expect(api.estudar_referencia).toHaveBeenCalledWith('r1')
    expect(api.definir_selecao_referencia.mock.invocationCallOrder[0]).toBeLessThan(
      api.estudar_referencia.mock.invocationCallOrder[0],
    )
    expect(wrapper.find('[data-testid="area-ficha"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('sem mudança na seleção, Estudar não salva a seleção', async () => {
    const ref = referencia([video(1, true)])
    api.listar_referencias.mockResolvedValue([ref])
    api.obter_referencia.mockResolvedValue(ref)
    api.estudar_referencia.mockResolvedValue({ jobs: 1 })
    const wrapper = montar(Referencias)
    await flushPromises()
    await flushPromises()
    await wrapper.find('[data-testid="btn-estudar-referencia"]').trigger('click')
    await flushPromises()
    expect(api.definir_selecao_referencia).not.toHaveBeenCalled()
    expect(api.estudar_referencia).toHaveBeenCalledWith('r1')
    wrapper.unmount()
  })

  it('o 409 da ferramenta de download aparece no alerta com a mensagem da API', async () => {
    const erro = Object.assign(new Error('Instale a ferramenta de download de vídeos em Sistema.'), { status: 409 })
    api.cadastrar_referencia.mockRejectedValue(erro)
    const wrapper = montar(Referencias)
    await flushPromises()
    await wrapper.find('[data-testid="campo-link-referencia"] input').setValue('https://youtu.be/abc')
    await wrapper.find('[data-testid="btn-adicionar-referencia"]').trigger('click')
    await flushPromises()
    const alerta = wrapper.find('[data-testid="erro-referencias"]')
    expect(alerta.exists()).toBe(true)
    expect(alerta.text()).toContain('Instale a ferramenta de download de vídeos em Sistema.')
    wrapper.unmount()
  })

  it('seleção acima de 10 desabilita o Estudar', async () => {
    const videos = Array.from({ length: 11 }, (_, i) => video(i + 1, i < 10))
    const ref = referencia(videos)
    api.listar_referencias.mockResolvedValue([ref])
    api.obter_referencia.mockResolvedValue(ref)
    const wrapper = montar(Referencias)
    await flushPromises()
    await flushPromises()
    const botao = () => wrapper.find('[data-testid="btn-estudar-referencia"]')
    expect(botao().attributes('disabled')).toBeUndefined()
    await wrapper.findAll('[data-testid="selecao-video"] input')[10].setValue(true)
    expect(wrapper.text()).toContain('11 de 1–10')
    expect(botao().attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })

  it('recarrega a referência a cada 3 s enquanto estuda e para no unmount', async () => {
    vi.useFakeTimers()
    const ref = referencia([video(1, true)], 'estudando')
    api.listar_referencias.mockResolvedValue([ref])
    api.obter_referencia.mockResolvedValue(ref)
    const wrapper = montar(Referencias)
    await flushPromises()
    const antes = api.obter_referencia.mock.calls.length
    await vi.advanceTimersByTimeAsync(3000)
    expect(api.obter_referencia.mock.calls.length).toBeGreaterThan(antes)
    wrapper.unmount()
    const depois = api.obter_referencia.mock.calls.length
    await vi.advanceTimersByTimeAsync(9000)
    expect(api.obter_referencia.mock.calls.length).toBe(depois)
  })
})

describe('rail com Referências', () => {
  function dentro_do_app(componente: Component): Component {
    return defineComponent({ render: () => h(VApp, null, { default: () => h(componente) }) })
  }
  it('o rail tem o item Referências apontando para /referencias', async () => {
    const wrapper = montar(dentro_do_app(RailApp), {
      rotas: [
        { path: '/', component: { template: '<div />' } },
        { path: '/referencias', component: { template: '<div />' } },
      ],
    })
    await flushPromises()
    const item = wrapper.find('[data-testid="rail-referencias"]')
    expect(item.exists()).toBe(true)
    expect(item.attributes('aria-label')).toBe('Referências')
    expect(wrapper.html()).toContain('/referencias')
    wrapper.unmount()
  })
})
