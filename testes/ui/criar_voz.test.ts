// vozes-gratis · 4.2 · Diálogo "Criar voz" (spec voz-local-voxcpm, "Vozes próprias" e "Autorização e exclusão";
// design D3). Monta o componente de verdade com Vuetify; o v-dialog teleporta o conteúdo para o body do happy-dom.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import type { Component } from 'vue'
import { criar_vuetify } from '../../frontend/src/vuetify'
import { corpo_documento, type ElementoMin } from './montar'

const api = vi.hoisted(() => ({
  listar_catalogo_vozes: vi.fn(),
  listar_vozes_locais: vi.fn(),
  criar_voz_desenhada: vi.fn(),
  clonar_voz: vi.fn(),
  previa_voz_desenhada: vi.fn(),
  excluir_voz_local: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)
const previa = vi.hoisted(() => ({ tocar_previa: vi.fn(), limpar_cache_previas: vi.fn() }))
vi.mock('../../frontend/src/componentes/voz/previa_voz', () => previa)

import CriarVoz from '../../frontend/src/componentes/voz/criar_voz.vue'
import VozConfig from '../../frontend/src/componentes/voz/voz_config.vue'

type El = ElementoMin & { hasAttribute(n: string): boolean; getAttribute(n: string): string | null }
const corpo_dom = (globalThis as unknown as { document: { body: never } }).document.body
const q = (seletor: string) => corpo_documento().querySelector(seletor) as El | null
const texto = () => corpo_documento().textContent ?? ''
const desabilitado = (seletor: string) => q(seletor)!.hasAttribute('disabled')

function montar_dom(componente: Component, props: Record<string, unknown> = {}) {
  return mount(componente, { props, global: { plugins: [criar_vuetify(), createPinia()] }, attachTo: corpo_dom })
}

async function clicar(seletor: string) {
  q(seletor)!.click()
  await flushPromises()
}

async function digitar(seletor: string, valor: string) {
  const campo = q(`${seletor} input, ${seletor} textarea`) as unknown as { value: string; dispatchEvent(e: unknown): void }
  campo.value = valor
  campo.dispatchEvent(new (globalThis as unknown as { Event: new (t: string) => unknown }).Event('input'))
  await flushPromises()
}

const DESCRICAO = 'voz feminina suave e acolhedora, narradora de documentário'

// Desenha, ouve (semente 111), pede outra variação (semente 222) e salva.
async function desenhar_ouvir_variar() {
  await digitar('[data-testid="nome-voz-desenhada"]', 'Lia')
  await digitar('[data-testid="descricao-voz"]', DESCRICAO)
  expect(desabilitado('[data-testid="btn-salvar-desenhada"]')).toBe(true)
  await clicar('[data-testid="btn-ouvir"]')
  await clicar('[data-testid="btn-outra-variacao"]')
}

describe('criar_voz · aba Desenhar', () => {
  beforeEach(() => {
    corpo_documento().innerHTML = ''
    api.previa_voz_desenhada.mockReset()
      .mockResolvedValueOnce({ semente: 111, wav_base64: 'AAA' })
      .mockResolvedValueOnce({ semente: 222, wav_base64: 'BBB' })
    api.criar_voz_desenhada.mockReset().mockResolvedValue({ voz: { id: 'lia', voz_id: 'voxcpm/lia' } })
  })

  it('descreve, ouve, troca a semente e salva com a última semente ouvida', async () => {
    const wrapper = montar_dom(CriarVoz)
    await flushPromises()
    expect(texto()).toContain('Descreva com clareza')
    expect(texto()).toContain("Evite 'grave' para voz de mulher.")

    await digitar('[data-testid="nome-voz-desenhada"]', 'Lia')
    await digitar('[data-testid="descricao-voz"]', DESCRICAO)
    expect(desabilitado('[data-testid="btn-salvar-desenhada"]')).toBe(true)

    await clicar('[data-testid="btn-ouvir"]')
    const primeira = api.previa_voz_desenhada.mock.calls[0][0]
    expect(primeira.descricao).toBe(DESCRICAO)
    expect(primeira.texto).toMatch(/\S/)
    expect(primeira.semente).toBeUndefined()
    expect(q('[data-testid="audio-previa"]')!.getAttribute('src')).toBe('data:audio/wav;base64,AAA')
    expect(q('[data-testid="semente-previa"]')!.textContent).toContain('111')
    expect(desabilitado('[data-testid="btn-salvar-desenhada"]')).toBe(false)

    await clicar('[data-testid="btn-outra-variacao"]')
    expect(api.previa_voz_desenhada.mock.calls[1][0].semente).toBeUndefined()
    expect(q('[data-testid="audio-previa"]')!.getAttribute('src')).toBe('data:audio/wav;base64,BBB')
    expect(q('[data-testid="semente-previa"]')!.textContent).toContain('222')

    await clicar('[data-testid="btn-salvar-desenhada"]')
    expect(api.criar_voz_desenhada).toHaveBeenCalledTimes(1)
    expect(api.criar_voz_desenhada.mock.calls[0][0]).toMatchObject({ nome: 'Lia', descricao: DESCRICAO, semente: 222 })
    expect(wrapper.emitted('salva')).toHaveLength(1)
    expect(wrapper.emitted('fechar')).toHaveLength(1)
    wrapper.unmount()
  })

  it('mudar a descrição depois de ouvir bloqueia o Salvar até ouvir de novo', async () => {
    const wrapper = montar_dom(CriarVoz)
    await flushPromises()
    await desenhar_ouvir_variar()
    await digitar('[data-testid="descricao-voz"]', 'voz masculina calma')
    expect(desabilitado('[data-testid="btn-salvar-desenhada"]')).toBe(true)
    wrapper.unmount()
  })

  it('motor não instalado (503) aparece em pt-BR', async () => {
    api.previa_voz_desenhada.mockReset().mockRejectedValue(
      Object.assign(new Error('O VoxCPM2 não está instalado.'), { status: 503, sugestao: 'Instale no painel Ferramentas.' }),
    )
    const wrapper = montar_dom(CriarVoz)
    await flushPromises()
    await digitar('[data-testid="descricao-voz"]', DESCRICAO)
    await clicar('[data-testid="btn-ouvir"]')
    const erro = q('[data-testid="erro-criar-voz"]')!.textContent ?? ''
    expect(erro).toContain('O VoxCPM2 não está instalado.')
    expect(erro).toContain('Instale no painel Ferramentas.')
    expect(desabilitado('[data-testid="btn-salvar-desenhada"]')).toBe(true)
    wrapper.unmount()
  })
})

describe('criar_voz · aba Clonar', () => {
  beforeEach(() => {
    corpo_documento().innerHTML = ''
    api.clonar_voz.mockReset()
  })

  async function abrir_clonar(): Promise<VueWrapper> {
    const wrapper = montar_dom(CriarVoz)
    await flushPromises()
    await clicar('[data-testid="aba-clonar"]')
    await digitar('[data-testid="nome-voz-clonada"]', 'Vó Lurdes')
    const arquivo = new File([new Uint8Array([1, 2, 3])], 'lurdes.mp3', { type: 'audio/mpeg' })
    await wrapper.findComponent({ name: 'VFileInput' }).setValue([arquivo])
    await flushPromises()
    return wrapper
  }

  it('enviar sem a autorização fica bloqueado', async () => {
    const wrapper = await abrir_clonar()
    expect(texto()).toContain('Tenho autorização para usar esta voz')
    expect(desabilitado('[data-testid="btn-enviar-clonada"]')).toBe(true)
    await clicar('[data-testid="btn-enviar-clonada"]')
    expect(api.clonar_voz).not.toHaveBeenCalled()

    await clicar('[data-testid="autorizacao-voz"] input')
    expect(desabilitado('[data-testid="btn-enviar-clonada"]')).toBe(false)
    wrapper.unmount()
  })

  it('o erro de duração do backend aparece e o diálogo continua aberto', async () => {
    api.clonar_voz.mockRejectedValue(
      Object.assign(new Error('O áudio de referência precisa ter de 5 a 30 segundos (tem 45 s).'), { status: 400 }),
    )
    const wrapper = await abrir_clonar()
    await digitar('[data-testid="transcricao-voz"]', 'Era uma vez')
    await clicar('[data-testid="autorizacao-voz"] input')
    await clicar('[data-testid="btn-enviar-clonada"]')
    expect(api.clonar_voz).toHaveBeenCalledTimes(1)
    const [arquivo, campos] = api.clonar_voz.mock.calls[0]
    expect((arquivo as File).name).toBe('lurdes.mp3')
    expect(campos).toMatchObject({ nome: 'Vó Lurdes', autorizacao: true, transcricao: 'Era uma vez' })
    expect(q('[data-testid="erro-criar-voz"]')!.textContent).toContain('de 5 a 30 segundos')
    expect(wrapper.emitted('salva')).toBeUndefined()
    wrapper.unmount()
  })
})

describe('voz_config · botão Criar voz', () => {
  beforeEach(() => {
    corpo_documento().innerHTML = ''
    api.previa_voz_desenhada.mockReset()
      .mockResolvedValueOnce({ semente: 111, wav_base64: 'AAA' })
      .mockResolvedValueOnce({ semente: 222, wav_base64: 'BBB' })
    api.criar_voz_desenhada.mockReset().mockResolvedValue({ voz: { id: 'lia', voz_id: 'voxcpm/lia' } })
  })

  it('salvar no diálogo fecha e pede para o seletor recarregar o catálogo', async () => {
    const wrapper = montar_dom(VozConfig, {
      modo: 'narrado', voz_narrador: 'kokoro/pf_dora', personagens: [], vozes: [{ id: 'kokoro/pf_dora', nome: 'Dora' }],
      salvar_modo: vi.fn(async () => {}), salvar_voz_narrador: vi.fn(async () => {}), salvar_voz_personagem: vi.fn(async () => {}),
    })
    await flushPromises()
    expect(q('[data-testid="modal-criar-voz"]')).toBeNull()
    await clicar('[data-testid="btn-criar-voz"]')
    expect(q('[data-testid="modal-criar-voz"]')).not.toBeNull()

    await desenhar_ouvir_variar()
    await clicar('[data-testid="btn-salvar-desenhada"]')
    expect(api.criar_voz_desenhada.mock.calls[0][0].semente).toBe(222)
    expect(wrapper.emitted('vozes-alteradas')).toHaveLength(1)
    expect(q('[data-testid="modal-criar-voz"]')).toBeNull()
    wrapper.unmount()
  })
})
