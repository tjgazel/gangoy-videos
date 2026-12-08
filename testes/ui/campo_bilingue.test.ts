// Tarefa 4.2 · Campo bilíngue (PT | EN) com botões de tradução e cliente traduzir_campo.
import { afterEach, describe, expect, it, vi } from 'vitest'
import CampoBilingue from '../../frontend/src/componentes/projeto/campo_bilingue.vue'
import { traduzir_campo } from '../../frontend/src/api'
import { montar } from './montar'

const BASE_ID = 'cb'

function montar_campo(props: Record<string, unknown> = {}) {
  return montar(CampoBilingue, {
    props: {
      rotulo: 'Imagem',
      pt: 'um gato',
      en: 'a cat',
      pt_salvo: 'um gato',
      en_salvo: 'a cat',
      desatualizada: false,
      traduzindo: false,
      max: 500,
      data_testid_base: BASE_ID,
      ...props,
    },
  })
}

const botao_desabilitado = (w: ReturnType<typeof montar_campo>, id: string) =>
  w.find(`[data-testid="${BASE_ID}-${id}"]`).attributes('disabled') !== undefined

describe('CampoBilingue', () => {
  it('emite update:pt e update:en ao editar os dois campos', async () => {
    const w = montar_campo()
    await w.find(`[data-testid="${BASE_ID}-pt"] textarea`).setValue('um cão')
    await w.find(`[data-testid="${BASE_ID}-en"] textarea`).setValue('a dog')
    expect(w.emitted('update:pt')?.[0]).toEqual(['um cão'])
    expect(w.emitted('update:en')?.[0]).toEqual(['a dog'])
  })

  it('habilita os botões quando salvo e preenchido e emite a direção', async () => {
    const w = montar_campo()
    expect(botao_desabilitado(w, 'pt-en')).toBe(false)
    expect(botao_desabilitado(w, 'en-pt')).toBe(false)
    await w.find(`[data-testid="${BASE_ID}-pt-en"]`).trigger('click')
    await w.find(`[data-testid="${BASE_ID}-en-pt"]`).trigger('click')
    expect(w.emitted('traduzir')).toEqual([['pt_en'], ['en_pt']])
  })

  it('desabilita com edição não salva e mostra "Salve para traduzir"', () => {
    const w = montar_campo({ pt: 'um gato preto' })
    expect(botao_desabilitado(w, 'pt-en')).toBe(true)
    expect(botao_desabilitado(w, 'en-pt')).toBe(true)
    expect(w.text()).toContain('Salve para traduzir')
  })

  it('trata null e vazio como iguais (sem edição) e desabilita com origem vazia', () => {
    const w = montar_campo({ pt: '', pt_salvo: null })
    expect(w.text()).not.toContain('Salve para traduzir')
    expect(botao_desabilitado(w, 'pt-en')).toBe(true)
    expect(botao_desabilitado(w, 'en-pt')).toBe(false)
    const w2 = montar_campo({ en: null, en_salvo: '' })
    expect(botao_desabilitado(w2, 'en-pt')).toBe(true)
    expect(botao_desabilitado(w2, 'pt-en')).toBe(false)
  })

  it('traduzindo mostra "Traduzindo…" e desabilita os dois botões', () => {
    const w = montar_campo({ traduzindo: true })
    expect(w.find(`[data-testid="${BASE_ID}-traduzindo"]`).text()).toContain('Traduzindo…')
    expect(botao_desabilitado(w, 'pt-en')).toBe(true)
    expect(botao_desabilitado(w, 'en-pt')).toBe(true)
  })

  it('desatualizada mostra o aviso, exceto enquanto traduz', () => {
    const w = montar_campo({ desatualizada: true })
    expect(w.find(`[data-testid="${BASE_ID}-desatualizada"]`).text()).toContain('Tradução desatualizada')
    const w2 = montar_campo({ desatualizada: true, traduzindo: true })
    expect(w2.find(`[data-testid="${BASE_ID}-desatualizada"]`).exists()).toBe(false)
  })
})

describe('traduzir_campo', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('faz POST em /traduzir com o corpo e devolve os jobs', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 202,
      statusText: '',
      json: async () => ({ jobs: [{ id: 'j1', referencia: 'cena:p1:2' }] }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    const corpo = { alvo: 'cena', chave: 2, campo: 'visual', direcao: 'pt_en' } as const

    await expect(traduzir_campo('p1', corpo)).resolves.toEqual({ jobs: [{ id: 'j1', referencia: 'cena:p1:2' }] })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('http://127.0.0.1:8787/api/projetos/p1/traduzir')
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify(corpo))
  })
})
