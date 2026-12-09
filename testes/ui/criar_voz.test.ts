// vozes-gratis · 4.2 · Diálogo "Criar voz" (spec voz-local-voxcpm, "Vozes próprias" e "Autorização e exclusão";
// design D3). Monta o componente de verdade com Vuetify; o v-dialog teleporta o conteúdo para o body do happy-dom.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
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
  obter_vozes_padrao: vi.fn(async () => ({ faltam: 0, aviso: null })),
  restaurar_vozes_padrao: vi.fn(),
  fechar_aviso_vozes_padrao: vi.fn(),
  listar_modelos_ollama: vi.fn(async () => [] as Array<{ nome: string; tamanho_bytes: number | null }>),
}))
vi.mock('../../frontend/src/api', () => api)
const previa = vi.hoisted(() => ({ tocar_previa: vi.fn(), limpar_cache_previas: vi.fn() }))
vi.mock('../../frontend/src/componentes/voz/previa_voz', () => previa)

import CriarVoz from '../../frontend/src/componentes/voz/criar_voz.vue'
import VozConfig from '../../frontend/src/componentes/voz/voz_config.vue'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'

type El = ElementoMin & { hasAttribute(n: string): boolean; getAttribute(n: string): string | null }
const corpo_dom = (globalThis as unknown as { document: { body: never } }).document.body
const q = (seletor: string) => corpo_documento().querySelector(seletor) as El | null
const texto = () => corpo_documento().textContent ?? ''
const desabilitado = (seletor: string) => q(seletor)!.hasAttribute('disabled')

// vozes-padrao · 4.10 · O projeto aberto traz o modelo do Ollama que traduz a descrição da voz.
const MODELO = 'qwen-teste'
function montar_dom(componente: Component, props: Record<string, unknown> = {}, com_projeto = true) {
  const pinia = createPinia()
  setActivePinia(pinia)
  if (com_projeto) useProjetoAtualStore().projeto = { id: 'p1', modelo: MODELO } as never
  return mount(componente, { props, global: { plugins: [criar_vuetify(), pinia] }, attachTo: corpo_dom })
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
const TRADUZIDA = 'soft, warm female voice, documentary narrator'
// Backend falso: traduz a DESCRICAO; o resto (já em inglês) volta como veio.
const descricao_modelo_de = (d: string) => (d === DESCRICAO ? TRADUZIDA : d)

// vozes-padrao · 4.7 · "Gerar 3 variações" pede três prévias (sem semente, o backend sorteia) e mostra A, B e C.
// O motor falso devolve a semente pedida ou 100 + n, e o áudio `W<n>`.
let n = 0
async function desenhar_gerar() {
  await digitar('[data-testid="nome-voz-desenhada"]', 'Lia')
  await digitar('[data-testid="descricao-voz"]', DESCRICAO)
  expect(desabilitado('[data-testid="btn-salvar-desenhada"]')).toBe(true)
  await clicar('[data-testid="btn-ouvir"]')
}

describe('criar_voz · aba Desenhar', () => {
  beforeEach(() => {
    corpo_documento().innerHTML = ''
    n = 0
    api.previa_voz_desenhada.mockReset().mockImplementation(async (corpo: { semente?: number; descricao: string }) => {
      n++
      return { semente: corpo.semente ?? 100 + n, wav_base64: `W${n}`, descricao_modelo: descricao_modelo_de(corpo.descricao) }
    })
    api.criar_voz_desenhada.mockReset().mockResolvedValue({ voz: { id: 'lia', voz_id: 'voxcpm/lia' } })
  })

  it('Variações no Criar voz: gera A, B e C e salva com a semente da escolhida', async () => {
    const wrapper = montar_dom(CriarVoz)
    await flushPromises()
    expect(texto()).toContain('Descreva com clareza')

    await desenhar_gerar()
    const chamadas = api.previa_voz_desenhada.mock.calls.map((c) => c[0])
    expect(chamadas).toHaveLength(3)
    expect(chamadas.every((c) => c.semente === undefined && c.modelo === MODELO && /\S/.test(c.texto))).toBe(true)
    // vozes-padrao · 4.10 · Só a A traduz; B e C usam exatamente a descrição que foi ao modelo.
    expect(chamadas.map((c) => c.descricao)).toEqual([DESCRICAO, TRADUZIDA, TRADUZIDA])
    expect(q('[data-testid="descricao-modelo"]')!.textContent).toContain(`Enviado ao modelo: ${TRADUZIDA}`)
    expect(q('[data-testid="audio-variacao-A"]')!.getAttribute('src')).toBe('data:audio/wav;base64,W1')
    expect(q('[data-testid="audio-variacao-C"]')!.getAttribute('src')).toBe('data:audio/wav;base64,W3')
    expect(q('[data-testid="variacao-B"]')!.textContent).toContain('102')
    expect(desabilitado('[data-testid="btn-salvar-desenhada"]')).toBe(false)

    await clicar('[data-testid="escolher-variacao-C"] input')
    await clicar('[data-testid="btn-salvar-desenhada"]')
    expect(api.criar_voz_desenhada.mock.calls[0][0]).toMatchObject({ nome: 'Lia', descricao: TRADUZIDA, semente: 103 })
    expect(wrapper.emitted('salva')).toHaveLength(1)
    expect(wrapper.emitted('fechar')).toHaveLength(1)
    wrapper.unmount()
  })

  it('Outras variações sorteia três novas; outra frase repete as mesmas sementes', async () => {
    const wrapper = montar_dom(CriarVoz)
    await flushPromises()
    await desenhar_gerar()
    await clicar('[data-testid="btn-outra-variacao"]')
    expect(api.previa_voz_desenhada.mock.calls.slice(3).every((c) => c[0].semente === undefined)).toBe(true)
    expect(q('[data-testid="variacao-A"]')!.textContent).toContain('104')

    await digitar('[data-testid="frase-voz"]', 'Boa noite, minha gente.')
    await clicar('[data-testid="btn-ouvir"]')
    const repetidas = api.previa_voz_desenhada.mock.calls.slice(6).map((c) => [c[0].semente, c[0].texto])
    expect(repetidas).toEqual([[104, 'Boa noite, minha gente.'], [105, 'Boa noite, minha gente.'], [106, 'Boa noite, minha gente.']])
    wrapper.unmount()
  })

  it('descrição já em inglês: não mostra o texto enviado ao modelo', async () => {
    const wrapper = montar_dom(CriarVoz)
    await flushPromises()
    await digitar('[data-testid="nome-voz-desenhada"]', 'Bob')
    await digitar('[data-testid="descricao-voz"]', 'old man, deep raspy voice')
    await clicar('[data-testid="btn-ouvir"]')
    expect(api.previa_voz_desenhada.mock.calls).toHaveLength(3)
    expect(q('[data-testid="descricao-modelo"]')).toBeNull()
    wrapper.unmount()
  })

  it('mudar a descrição depois de ouvir bloqueia o Salvar até gerar de novo', async () => {
    const wrapper = montar_dom(CriarVoz)
    await flushPromises()
    await desenhar_gerar()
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

// vozes-padrao · 4.11 · Na tela Sistema não há projeto aberto: o modal pede o modelo do Ollama que traduz.
describe('criar_voz · modelo para traduzir', () => {
  beforeEach(() => {
    corpo_documento().innerHTML = ''
    n = 0
    api.previa_voz_desenhada.mockReset().mockImplementation(async (corpo: { semente?: number; descricao: string }) => {
      n++
      return { semente: corpo.semente ?? 100 + n, wav_base64: `W${n}`, descricao_modelo: descricao_modelo_de(corpo.descricao) }
    })
    api.listar_modelos_ollama.mockReset().mockResolvedValue([
      { nome: 'gemma-local', tamanho_bytes: 1 },
      { nome: 'llama-local', tamanho_bytes: 2 },
    ])
  })

  it('Criar voz fora de um projeto: mostra o campo com o 1º modelo e a prévia envia esse modelo', async () => {
    const wrapper = montar_dom(CriarVoz, {}, false)
    await flushPromises()
    expect(api.listar_modelos_ollama).toHaveBeenCalled()
    expect(q('[data-testid="modelo-traducao"]')!.textContent).toContain('gemma-local')
    expect(q('[data-testid="aviso-sem-ollama"]')).toBeNull()

    await desenhar_gerar()
    const chamadas = api.previa_voz_desenhada.mock.calls.map((c) => c[0])
    expect(chamadas).toHaveLength(3)
    expect(chamadas.every((c) => c.modelo === 'gemma-local')).toBe(true)
    wrapper.unmount()
  })

  it('Criar voz dentro de um projeto: sem o campo, envia o modelo do projeto', async () => {
    const wrapper = montar_dom(CriarVoz)
    await flushPromises()
    expect(q('[data-testid="modelo-traducao"]')).toBeNull()
    expect(q('[data-testid="aviso-sem-ollama"]')).toBeNull()

    await desenhar_gerar()
    expect(api.previa_voz_desenhada.mock.calls.every((c) => c[0].modelo === MODELO)).toBe(true)
    wrapper.unmount()
  })

  it('escolher_modelo (tela Sistema): mostra o campo mesmo com projeto aberto, já com o modelo do projeto', async () => {
    api.listar_modelos_ollama.mockReset().mockResolvedValue([
      { nome: 'gemma-local', tamanho_bytes: 1 },
      { nome: MODELO, tamanho_bytes: 2 },
    ])
    const wrapper = montar_dom(CriarVoz, { escolher_modelo: true })
    await flushPromises()
    expect(api.listar_modelos_ollama).toHaveBeenCalled()
    expect(q('[data-testid="modelo-traducao"]')!.textContent).toContain(MODELO)

    await desenhar_gerar()
    expect(api.previa_voz_desenhada.mock.calls.every((c) => c[0].modelo === MODELO)).toBe(true)
    wrapper.unmount()
  })

  it('escolher_modelo com o modelo do projeto fora do Ollama: começa no 1º modelo instalado', async () => {
    const wrapper = montar_dom(CriarVoz, { escolher_modelo: true })
    await flushPromises()
    expect(q('[data-testid="modelo-traducao"]')!.textContent).toContain('gemma-local')
    wrapper.unmount()
  })

  it('Ollama sem modelos: o campo some, mostra o aviso e a prévia vai sem modelo', async () => {
    api.listar_modelos_ollama.mockReset().mockResolvedValue([])
    const wrapper = montar_dom(CriarVoz, {}, false)
    await flushPromises()
    expect(q('[data-testid="modelo-traducao"]')).toBeNull()
    expect(q('[data-testid="aviso-sem-ollama"]')!.textContent).toContain('Sem Ollama: escreva a descrição em inglês.')

    await desenhar_gerar()
    expect(api.previa_voz_desenhada.mock.calls.every((c) => c[0].modelo === undefined)).toBe(true)
    wrapper.unmount()
  })

  it('Ollama fora do ar: mostra o aviso', async () => {
    api.listar_modelos_ollama.mockReset().mockRejectedValue(new Error('ECONNREFUSED'))
    const wrapper = montar_dom(CriarVoz, {}, false)
    await flushPromises()
    expect(q('[data-testid="modelo-traducao"]')).toBeNull()
    expect(q('[data-testid="aviso-sem-ollama"]')).not.toBeNull()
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
    n = 0
    api.previa_voz_desenhada.mockReset().mockImplementation(async (corpo: { semente?: number; descricao: string }) => {
      n++
      return { semente: corpo.semente ?? 100 + n, wav_base64: `W${n}`, descricao_modelo: descricao_modelo_de(corpo.descricao) }
    })
    api.criar_voz_desenhada.mockReset().mockResolvedValue({ voz: { id: 'lia', voz_id: 'voxcpm/lia' } })
  })

  it('salvar no diálogo fecha e pede para o seletor recarregar o catálogo', async () => {
    const wrapper = montar_dom(VozConfig, {
      modo: 'narrado', voz_narrador: 'voxcpm/padrao-narrador_f', personagens: [], vozes: [{ id: 'voxcpm/padrao-narrador_f', nome: 'Narradora' }],
      salvar_modo: vi.fn(async () => {}), salvar_voz_narrador: vi.fn(async () => {}), salvar_voz_personagem: vi.fn(async () => {}),
    })
    await flushPromises()
    expect(q('[data-testid="modal-criar-voz"]')).toBeNull()
    await clicar('[data-testid="btn-criar-voz"]')
    expect(q('[data-testid="modal-criar-voz"]')).not.toBeNull()

    await desenhar_gerar()
    await clicar('[data-testid="btn-salvar-desenhada"]')
    expect(api.criar_voz_desenhada.mock.calls[0][0].semente).toBe(101)
    expect(wrapper.emitted('vozes-alteradas')).toHaveLength(1)
    expect(q('[data-testid="modal-criar-voz"]')).toBeNull()
    wrapper.unmount()
  })
})

// voz-exclusiva-personagem · 5.2 · "Criar voz pelo cartão": `genero_inicial` e `faixa_inicial` preenchem
// gênero e faixa nas duas abas; salvar a desenhada envia esses valores.
describe('criar_voz · gênero e faixa iniciais', () => {
  beforeEach(() => {
    corpo_documento().innerHTML = ''
    n = 0
    api.previa_voz_desenhada.mockReset().mockImplementation(async (corpo: { semente?: number; descricao: string }) => {
      n++
      return { semente: corpo.semente ?? 100 + n, wav_base64: `W${n}`, descricao_modelo: descricao_modelo_de(corpo.descricao) }
    })
    api.criar_voz_desenhada.mockReset().mockResolvedValue({ id: 'rui', voz_id: 'voxcpm/rui' })
  })

  const selecionados = (w: VueWrapper) =>
    w.findAllComponents({ name: 'VSelect' }).filter((s) => ['Gênero', 'Faixa etária'].includes(s.props('label') as string)).map((s) => s.props('modelValue'))

  it('abre com masculino e idoso nas abas Desenhar e Clonar e salva com eles', async () => {
    const wrapper = montar_dom(CriarVoz, { genero_inicial: 'masculino', faixa_inicial: 'idoso' })
    await flushPromises()
    expect(selecionados(wrapper)).toEqual(['masculino', 'idoso'])
    await desenhar_gerar()
    await clicar('[data-testid="btn-salvar-desenhada"]')
    expect(api.criar_voz_desenhada.mock.calls[0][0]).toMatchObject({ genero: 'masculino', faixa_etaria: 'idoso' })
    wrapper.unmount()

    const outro = montar_dom(CriarVoz, { genero_inicial: 'feminino', faixa_inicial: 'crianca' })
    await flushPromises()
    await clicar('[data-testid="aba-clonar"]')
    expect(selecionados(outro)).toEqual(['feminino', 'crianca'])
    outro.unmount()
  })

  it('sem as props mantém o padrão (sem gênero, adulto)', async () => {
    const wrapper = montar_dom(CriarVoz)
    await flushPromises()
    expect(selecionados(wrapper)).toEqual([null, 'adulto'])
    wrapper.unmount()
  })
})
