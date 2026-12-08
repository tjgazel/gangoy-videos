// voz-provedores · 2.4 · Modal de teste cego de vozes (spec telas-projeto, "Teste cego de vozes"; design D5).
// Monta o componente de verdade com Vuetify; o v-dialog teleporta o conteúdo para o body do happy-dom.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import type { Component } from 'vue'
import { criar_vuetify } from '../../frontend/src/vuetify'
import { corpo_documento, type ElementoMin } from './montar'

const api = vi.hoisted(() => ({ listar_catalogo_vozes: vi.fn() }))
vi.mock('../../frontend/src/api', () => api)
const previa = vi.hoisted(() => ({ tocar_previa: vi.fn(), limpar_cache_previas: vi.fn() }))
vi.mock('../../frontend/src/componentes/voz/previa_voz', () => previa)

import TesteCegoVoz from '../../frontend/src/componentes/voz/teste_cego_voz.vue'
import VozConfig from '../../frontend/src/componentes/voz/voz_config.vue'
import CardPersonagem from '../../frontend/src/componentes/projeto/card_personagem.vue'

type El = ElementoMin & { hasAttribute(n: string): boolean }
type Raiz = { querySelectorAll(s: string): ArrayLike<El> }
const corpo_dom = (globalThis as unknown as { document: { body: never } }).document.body
const q = (seletor: string) => corpo_documento().querySelector(seletor) as El | null
const qa = (seletor: string, raiz?: El): El[] =>
  Array.from(((raiz ?? corpo_documento()) as unknown as Raiz).querySelectorAll(seletor))
const texto = () => corpo_documento().textContent ?? ''

function voz(id: string, nome: string, extra: Record<string, unknown> = {}) {
  const provedor = id.split('/')[0]
  return {
    id, provedor, voice_id: id.split('/')[1], nome, idioma: 'pt-BR', genero: 'feminino', faixa_etaria: 'adulto',
    origem: 'original', disponivel: true, custo_creditos_por_caractere: provedor === 'eleven' ? 1 : 0,
    modelo_padrao: provedor === 'eleven' ? 'eleven_multilingual_v2' : provedor === 'voxcpm' ? 'voxcpm2' : 'kokoro', ...extra,
  }
}

const KOKORO = [
  voz('kokoro/pf_dora', 'Dora Kokoro'),
  voz('kokoro/pf_dora@tom+3', 'Dora tom+3', { origem: 'mistura' }),
  voz('kokoro/pf_ana', 'Ana Kokoro'),
  voz('kokoro/pf_dora@tom-2', 'Dora tom-2', { origem: 'ajuste' }),
  voz('kokoro/pm_alex', 'Alex Kokoro', { genero: 'masculino' }),
]
const ELEVEN = [
  voz('eleven/abc', 'Bela Eleven'),
  voz('eleven/def', 'Carla Eleven', { custo_creditos_por_caractere: 0.5, idioma: null }),
  voz('eleven/ghi', 'Rui Eleven', { genero: 'masculino' }),
  voz('eleven/jkl', 'Vó Eleven', { faixa_etaria: 'idoso' }),
  voz('eleven/mno', 'Inglesa Eleven', { idioma: 'en' }),
]
// vozes-gratis · 4.1 · Vozes próprias do VoxCPM2 (locais, custo zero).
const VOXCPM = [
  voz('voxcpm/lia', 'Lia VoxCPM', { origem: 'design' }),
  voz('voxcpm/bia', 'Bia VoxCPM', { origem: 'clonada' }),
  voz('voxcpm/teo', 'Teo VoxCPM', { genero: 'masculino', origem: 'design' }),
  voz('voxcpm/eng', 'Inglesa VoxCPM', { idioma: 'en' }),
]
const NOMES = [...KOKORO, ...ELEVEN].map((v) => v.nome)
const FRASE_120 = 'a'.repeat(120)

function montar_dom(componente: Component, props: Record<string, unknown>) {
  return mount(componente, { props, global: { plugins: [criar_vuetify(), createPinia()] }, attachTo: corpo_dom })
}

function montar_modal(extra: Record<string, unknown> = {}) {
  const salvar_voz = vi.fn(async () => {})
  const wrapper = montar_dom(TesteCegoVoz, { papel: 'personagem', nome: 'Lurdes', genero: 'feminino', faixa: 'adulto', salvar_voz, ...extra })
  return { wrapper, salvar_voz }
}

async function digitar_frase(valor: string) {
  const campo = q('[data-testid="frase-teste-cego"] textarea') as unknown as { value: string; dispatchEvent(e: unknown): void }
  campo.value = valor
  campo.dispatchEvent(new (globalThis as unknown as { Event: new (t: string) => unknown }).Event('input'))
  await flushPromises()
}

async function clicar(seletor: string, raiz?: El) {
  const alvo = raiz ? raiz.querySelector(seletor) : q(seletor)
  alvo!.click()
  await flushPromises()
}

const cards = () => qa('[data-testid="candidato-teste-cego"]')
// Depois de "Revelar": id do candidato com aquela letra, pelo nome revelado no card.
function id_revelado(letra: string): string {
  const card = cards().find((c) => c.querySelector('[data-testid="letra-candidato"]')!.textContent!.trim() === letra)!
  const nome = card.querySelector('[data-testid="nome-revelado"]')!.textContent!
  return [...KOKORO, ...ELEVEN, ...VOXCPM].find((v) => nome.includes(v.nome))!.id
}

describe('teste_cego_voz', () => {
  beforeEach(() => {
    corpo_documento().innerHTML = ''
    api.listar_catalogo_vozes.mockReset().mockResolvedValue({ vozes: [...KOKORO, ...ELEVEN], avisos: [] })
    previa.tocar_previa.mockReset().mockResolvedValue(undefined)
  })

  it('quatro candidatos anônimos A–D: dois Kokoro e dois ElevenLabs do gênero e da faixa, sem nome nem provedor', async () => {
    const { wrapper } = montar_modal()
    await flushPromises()
    expect(cards()).toHaveLength(4)
    expect(qa('[data-testid="letra-candidato"]').map((e) => e.textContent!.trim())).toEqual(['A', 'B', 'C', 'D'])
    for (const nome of NOMES) expect(texto()).not.toContain(nome)
    expect(texto()).not.toMatch(/ElevenLabs|Kokoro|eleven\/|kokoro\//)
    expect(q('[data-testid="nome-revelado"]')).toBeNull()

    await clicar('[data-testid="btn-revelar"]')
    const ids = ['A', 'B', 'C', 'D'].map(id_revelado)
    expect(ids.filter((id) => id.startsWith('kokoro/'))).toHaveLength(2)
    expect(ids.filter((id) => id.startsWith('eleven/')).sort()).toEqual(['eleven/abc', 'eleven/def'])
    expect(ids).not.toContain('kokoro/pm_alex')
    wrapper.unmount()
  })

  it('ouve os quatro, revela e escolhe B: salva a voz de B pela função recebida e fecha', async () => {
    const { wrapper, salvar_voz } = montar_modal()
    await flushPromises()
    await clicar('[data-testid="btn-confirmar-custo"]')
    for (const card of cards()) await clicar('[data-testid="player-cego"]', card)
    expect(previa.tocar_previa).toHaveBeenCalledTimes(4)
    const frase = (q('[data-testid="frase-teste-cego"] textarea') as unknown as { value: string }).value
    for (const [, texto_previa] of previa.tocar_previa.mock.calls) expect(texto_previa).toBe(frase)

    await clicar('[data-testid="btn-revelar"]')
    const id_b = id_revelado('B')
    const card_b = cards()[1]
    expect(card_b.querySelector('[data-testid="nome-revelado"]')!.textContent).toMatch(/ElevenLabs|Kokoro/)
    await clicar('[data-testid="btn-escolher"]', card_b)
    expect(salvar_voz).toHaveBeenCalledTimes(1)
    expect(salvar_voz).toHaveBeenCalledWith(id_b)
    expect(wrapper.emitted('fechar')).toHaveLength(1)
    wrapper.unmount()
  })

  it('custo antes das prévias: frase de 120 caracteres mostra os créditos e nada pago toca sem confirmar', async () => {
    const { wrapper } = montar_modal()
    await flushPromises()
    await digitar_frase(FRASE_120)
    // 120 × 1 (eleven/abc) + 120 × 0,5 (eleven/def) = 180 créditos.
    expect(q('[data-testid="custo-previas"]')!.textContent).toContain('180 créditos')
    for (const card of cards()) await clicar('[data-testid="player-cego"]', card)
    expect(previa.tocar_previa).not.toHaveBeenCalled()

    await clicar('[data-testid="btn-confirmar-custo"]')
    for (const card of cards()) await clicar('[data-testid="player-cego"]', card)
    expect(previa.tocar_previa).toHaveBeenCalledTimes(4)
    expect(previa.tocar_previa.mock.calls.every(([, t]) => t === FRASE_120)).toBe(true)

    // Mudar a frase muda o custo: pede confirmação de novo.
    previa.tocar_previa.mockClear()
    await digitar_frase('b'.repeat(10))
    expect(q('[data-testid="custo-previas"]')!.textContent).toContain('15 créditos')
    for (const card of cards()) await clicar('[data-testid="player-cego"]', card)
    expect(previa.tocar_previa).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('frase limitada a 300 caracteres', async () => {
    const { wrapper } = montar_modal()
    await flushPromises()
    await digitar_frase('c'.repeat(350))
    expect(q('[data-testid="custo-previas"]')!.textContent).toContain('450 créditos')
    wrapper.unmount()
  })

  it('ElevenLabs indisponível: avisa e oferece quatro candidatos Kokoro, sem custo', async () => {
    api.listar_catalogo_vozes.mockResolvedValue({ vozes: KOKORO, avisos: ['ElevenLabs indisponível: chave não configurada.'] })
    const { wrapper } = montar_modal()
    await flushPromises()
    expect(q('[data-testid="aviso-provedor"]')!.textContent).toContain('ElevenLabs')
    expect(cards()).toHaveLength(4)
    expect(q('[data-testid="custo-previas"]')).toBeNull()
    for (const card of cards()) await clicar('[data-testid="player-cego"]', card)
    expect(previa.tocar_previa).toHaveBeenCalledTimes(4)
    expect(previa.tocar_previa.mock.calls.every(([id]) => String(id).startsWith('kokoro/'))).toBe(true)
    await clicar('[data-testid="btn-revelar"]')
    expect(['A', 'B', 'C', 'D'].map(id_revelado).every((id) => id.startsWith('kokoro/'))).toBe(true)
    wrapper.unmount()
  })

  it('ElevenLabs só com vozes em outro idioma: usa as multilíngues e avisa', async () => {
    const em_ingles = [
      voz('eleven/en1', 'Roger Eleven', { idioma: 'en' }),
      voz('eleven/en2', 'Sarah Eleven', { idioma: 'en' }),
      voz('eleven/en3', 'Laura Eleven', { idioma: 'en' }),
    ]
    api.listar_catalogo_vozes.mockResolvedValue({ vozes: [...KOKORO, ...em_ingles], avisos: [] })
    const { wrapper } = montar_modal()
    await flushPromises()
    expect(texto()).toContain('Sem vozes ElevenLabs marcadas como português')
    expect(texto()).not.toContain('Sem vozes ElevenLabs disponíveis')
    expect(q('[data-testid="custo-previas"]')).not.toBeNull()
    await clicar('[data-testid="btn-revelar"]')
    const cartoes = cards().map((c) => c.querySelector('[data-testid="nome-revelado"]')!.textContent!)
    expect(cartoes.filter((n) => /Roger|Sarah|Laura/.test(n))).toHaveLength(2)
    expect(cartoes.filter((n) => n.includes('Kokoro'))).toHaveLength(2)
    wrapper.unmount()
  })

  it('três provedores: pelo menos um Kokoro, um VoxCPM2 e um ElevenLabs, anônimos até revelar', async () => {
    api.listar_catalogo_vozes.mockResolvedValue({ vozes: [...KOKORO, ...VOXCPM, ...ELEVEN], avisos: [] })
    const { wrapper } = montar_modal()
    await flushPromises()
    expect(cards()).toHaveLength(4)
    for (const nome of [...NOMES, ...VOXCPM.map((v) => v.nome)]) expect(texto()).not.toContain(nome)
    expect(texto()).not.toMatch(/VoxCPM|voxcpm\//)
    await clicar('[data-testid="btn-revelar"]')
    const ids = ['A', 'B', 'C', 'D'].map(id_revelado)
    for (const prefixo of ['kokoro/', 'voxcpm/', 'eleven/']) expect(ids.some((id) => id.startsWith(prefixo))).toBe(true)
    expect(ids).not.toContain('voxcpm/teo')
    expect(ids).not.toContain('voxcpm/eng')
    expect(new Set(ids).size).toBe(4)
    expect(texto()).toContain('Local (VoxCPM2)')
    wrapper.unmount()
  })

  it('sem ElevenLabs: avisa e os quatro candidatos vêm de Kokoro e VoxCPM2, sem custo', async () => {
    api.listar_catalogo_vozes.mockResolvedValue({ vozes: [...KOKORO, ...VOXCPM], avisos: ['ElevenLabs indisponível: chave não configurada.'] })
    const { wrapper } = montar_modal()
    await flushPromises()
    expect(q('[data-testid="aviso-provedor"]')!.textContent).toContain('ElevenLabs')
    expect(cards()).toHaveLength(4)
    expect(q('[data-testid="custo-previas"]')).toBeNull()
    await clicar('[data-testid="btn-revelar"]')
    const ids = ['A', 'B', 'C', 'D'].map(id_revelado)
    expect(ids.every((id) => id.startsWith('kokoro/') || id.startsWith('voxcpm/'))).toBe(true)
    expect(ids.some((id) => id.startsWith('kokoro/'))).toBe(true)
    expect(ids.some((id) => id.startsWith('voxcpm/'))).toBe(true)
    wrapper.unmount()
  })

  it('fechar sem salvar não chama salvar_voz', async () => {
    const { wrapper, salvar_voz } = montar_modal()
    await flushPromises()
    await clicar('[data-testid="btn-revelar"]')
    await clicar('[data-testid="btn-fechar"]')
    expect(salvar_voz).not.toHaveBeenCalled()
    expect(wrapper.emitted('fechar')).toHaveLength(1)
    wrapper.unmount()
  })
})

describe('card_personagem · botão Testar vozes', () => {
  beforeEach(() => {
    corpo_documento().innerHTML = ''
    api.listar_catalogo_vozes.mockReset().mockResolvedValue({ vozes: [...KOKORO, ...ELEVEN], avisos: [] })
  })

  it('abre o modal com o gênero do card e salva só a voz escolhida', async () => {
    const lurdes = {
      id: 'lurdes', projeto_id: 'p1', nome: 'Lurdes', descricao_visual: '', voz: null, genero: 'feminino', faixa_etaria: 'adulto',
    }
    const salvar = vi.fn(async () => {})
    const wrapper = montar_dom(CardPersonagem, { personagem: lurdes, vozes: [], salvar })
    await flushPromises()
    await clicar('[data-testid="personagem-testar-vozes"]')
    expect(cards()).toHaveLength(4)
    await clicar('[data-testid="btn-revelar"]')
    const id_a = id_revelado('A')
    expect([...KOKORO, ...ELEVEN].find((v) => v.id === id_a)!.genero).toBe('feminino')
    await clicar('[data-testid="btn-escolher"]', cards()[0])
    expect(salvar).toHaveBeenCalledWith({ voz: id_a })
    wrapper.unmount()
  })
})

describe('voz_config · botão Testar vozes', () => {
  const personagens = [
    { id: 'lurdes', projeto_id: 'p1', nome: 'Lurdes', descricao_visual: '', voz: null, genero: 'feminino', faixa_etaria: 'adulto' },
  ]
  function props() {
    return {
      modo: 'personagens', voz_narrador: 'kokoro/pf_dora', personagens, vozes: [{ id: 'kokoro/pf_dora', nome: 'Dora' }],
      salvar_modo: vi.fn(async () => {}), salvar_voz_narrador: vi.fn(async () => {}), salvar_voz_personagem: vi.fn(async () => {}),
    }
  }

  beforeEach(() => {
    corpo_documento().innerHTML = ''
    api.listar_catalogo_vozes.mockReset().mockResolvedValue({ vozes: [...KOKORO, ...ELEVEN], avisos: [] })
    previa.tocar_previa.mockReset().mockResolvedValue(undefined)
  })

  it('o botão Testar vozes do narrador abre o modal', async () => {
    const p = props()
    const wrapper = montar_dom(VozConfig, p)
    await flushPromises()
    expect(q('[data-testid="candidato-teste-cego"]')).toBeNull()
    await clicar('[data-testid="btn-testar-vozes-narrador"]')
    expect(api.listar_catalogo_vozes).toHaveBeenCalledTimes(1)
    expect(cards()).toHaveLength(4)
    await clicar('[data-testid="btn-fechar"]')
    expect(p.salvar_voz_narrador).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('escolher B para a Lurdes salva pela rota de personagem', async () => {
    const p = props()
    const wrapper = montar_dom(VozConfig, p)
    await flushPromises()
    await clicar('[data-testid="btn-testar-vozes-p-0"]')
    await clicar('[data-testid="btn-revelar"]')
    const id_b = id_revelado('B')
    await clicar('[data-testid="btn-escolher"]', cards()[1])
    expect(p.salvar_voz_personagem).toHaveBeenCalledWith('lurdes', id_b)
    expect(p.salvar_voz_narrador).not.toHaveBeenCalled()
    expect(q('[data-testid="candidato-teste-cego"]')).toBeNull()
    wrapper.unmount()
  })

  // A ordem dos candidatos é sorteada; os testes abaixo acham o card pela voz revelada.
  function card_da_voz(id: string): El {
    const nome = [...KOKORO, ...ELEVEN].find((v) => v.id === id)!.nome
    return cards().find((c) => c.querySelector('[data-testid="nome-revelado"] strong')!.textContent!.trim() === nome)!
  }

  async function escolher_no_teste(id: string) {
    await clicar('[data-testid="btn-testar-vozes-p-0"]')
    await clicar('[data-testid="btn-revelar"]')
    await clicar('[data-testid="btn-escolher"]', card_da_voz(id))
  }

  it('sem voz salva, escolher a voz exibida por padrão grava a voz', async () => {
    const p = props()
    const wrapper = montar_dom(VozConfig, p)
    await flushPromises()
    await escolher_no_teste('kokoro/pf_dora')
    expect(p.salvar_voz_personagem).toHaveBeenCalledWith('lurdes', 'kokoro/pf_dora')
    wrapper.unmount()
  })

  it('com voz salva, escolher a mesma não grava; trocar e voltar grava as duas vezes', async () => {
    const p = { ...props(), personagens: [{ ...personagens[0], voz: 'pf_dora' }] }
    const wrapper = montar_dom(VozConfig, p)
    await flushPromises()
    await escolher_no_teste('kokoro/pf_dora')
    expect(p.salvar_voz_personagem).not.toHaveBeenCalled()
    await escolher_no_teste('eleven/abc')
    await escolher_no_teste('kokoro/pf_dora')
    expect(p.salvar_voz_personagem.mock.calls).toEqual([['lurdes', 'eleven/abc'], ['lurdes', 'kokoro/pf_dora']])
    wrapper.unmount()
  })
})
