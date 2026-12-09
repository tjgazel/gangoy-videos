// estudio-base · 4.4 · D9 · Aba Séries do canal: grade de cards com os 6 pontos de etapa, busca sem acento,
// estado vazio com "Criar primeira série" e nenhuma classe do Vuetify. `fetch` simulado e router em memória.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import LayoutCanal from '../../frontend/src/telas/canal/layout_canal.vue'

// O tsconfig.node (que inclui os testes) não tem a lib DOM.
interface El {
  textContent: string | null
  value: string
  className: string
  dispatchEvent(e: unknown): boolean
  getAttribute(n: string): string | null
  querySelector(s: string): El | null
  querySelectorAll(s: string): ArrayLike<El>
}
const g = globalThis as unknown as {
  document: { body: El & { innerHTML: string } }
  Event: new (t: string, o?: object) => unknown
}
const corpo = g.document.body

const canal = {
  id: 'c1',
  nome: 'Gangoy Bíblia',
  publico: 'Adultos',
  feito_para_criancas: false,
  idioma: 'pt',
  marca: { cor_principal: '#7C5CFF', cor_destaque: '#F5B700', fonte_titulos: 'Inter', logo: null },
  criado_em: 1,
  atualizado_em: 2,
  referencias: [],
}

function serie(id: string, titulo: string) {
  return { id, titulo, descricao: '', modelo: 'llama3', atualizado_em: Date.now() - 3_600_000 }
}

const ESTADOS = ['pronta', 'andamento', 'pendente', 'bloqueada', 'bloqueada', 'erro']
const pipeline = {
  etapas: ['roteiro', 'personagens', 'cenas', 'voz', 'render', 'montagem'].map((id, i) => ({
    id,
    estado: ESTADOS[i],
    feitas: 0,
    total: 1,
  })),
}

type Corpo = { status?: number; corpo: unknown }

function mockarApi(series: unknown[]) {
  const rotas: Record<string, Corpo> = {
    'GET /api/canais/c1': { corpo: { canal } },
    'GET /api/canais/c1/series': { corpo: { series } },
  }
  const fetchMock = vi.fn(async (url: string, init?: { method?: string }) => {
    const caminho = new URL(url).pathname
    const chave = `${init?.method ?? 'GET'} ${caminho}`
    const resp = /^GET \/api\/projetos\/[^/]+\/pipeline$/.test(chave)
      ? { corpo: pipeline }
      : (rotas[chave] ?? { status: 404, corpo: { erro: 'não achei' } })
    const status = resp.status ?? 200
    return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => resp.corpo }
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

let montados: VueWrapper[] = []
afterEach(() => {
  montados.forEach((w) => w.unmount())
  montados = []
  corpo.innerHTML = ''
  vi.unstubAllGlobals()
})

async function abrirSeries(): Promise<Router> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/canais/:id/series/nova', component: { template: '<div>wizard</div>' } },
      { path: '/canais/:id/:aba(visao-geral|series|identidade|referencias)', component: LayoutCanal },
      { path: '/projetos/:id', component: { template: '<div>projeto</div>' } },
    ],
  })
  await router.push('/canais/c1/series')
  await router.isReady()
  const w = mount({ template: '<RouterView />' }, { attachTo: corpo as never, global: { plugins: [createPinia(), router] } })
  montados.push(w)
  await flushPromises()
  return router
}

const cards = () => Array.from(corpo.querySelectorAll('[data-testid="card-serie"]'))

describe('aba Séries do canal', () => {
  it('Estado vazio: lista vazia mostra "Criar primeira série", que leva ao wizard do canal', async () => {
    mockarApi([])
    await abrirSeries()

    const botao = Array.from(corpo.querySelectorAll('a')).find((a) => a.textContent?.includes('Criar primeira série'))
    expect(botao).toBeDefined()
    expect(botao!.getAttribute('href')).toBe('/canais/c1/series/nova')
    expect(cards()).toHaveLength(0)
  })

  it('"Nova série" aponta para o wizard do canal', async () => {
    mockarApi([serie('p1', 'Gênesis — Livro 1')])
    await abrirSeries()

    const botao = Array.from(corpo.querySelectorAll('a')).find((a) => a.textContent?.trim() === 'Nova série')
    expect(botao!.getAttribute('href')).toBe('/canais/c1/series/nova')
  })

  it('a busca "genesis" acha "Gênesis — Livro 1" e esconde as outras; sem resultado avisa', async () => {
    mockarApi([serie('p1', 'Gênesis — Livro 1'), serie('p2', 'Êxodo'), serie('p3', 'Salmos')])
    await abrirSeries()
    expect(cards()).toHaveLength(3)

    const busca = corpo.querySelector('[data-testid="busca-series"]')!
    busca.value = 'genesis'
    busca.dispatchEvent(new g.Event('input', { bubbles: true }))
    await flushPromises()

    expect(cards()).toHaveLength(1)
    expect(cards()[0].textContent).toContain('Gênesis — Livro 1')

    busca.value = 'zzz'
    busca.dispatchEvent(new g.Event('input', { bubbles: true }))
    await flushPromises()
    expect(cards()).toHaveLength(0)
    expect(corpo.textContent).toContain('Nenhuma série com esse título')
    expect(corpo.textContent).not.toContain('Criar primeira série')
  })

  it('o card mostra título, modelo, os 6 pontos de etapa do pipeline e leva a /projetos/<id>', async () => {
    const fetchMock = mockarApi([serie('p1', 'Gênesis — Livro 1')])
    await abrirSeries()

    const card = cards()[0]
    expect(card.textContent).toContain('Gênesis — Livro 1')
    expect(card.textContent).toContain('llama3')
    expect(card.getAttribute('href')).toBe('/projetos/p1')

    const pontos = Array.from(card.querySelectorAll('[data-testid="ponto-etapa"]'))
    expect(pontos).toHaveLength(6)
    expect(pontos.map((p) => p.getAttribute('aria-label'))).toEqual([
      'Roteiro: pronta',
      'Personagens: em andamento',
      'Cenas: pendente',
      'Voz: bloqueada',
      'Render: bloqueada',
      'Montagem: erro',
    ])
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/api/projetos/p1/pipeline'))).toBe(true)
  })

  it('nenhuma classe do Vuetify (v-) na aba', async () => {
    mockarApi([serie('p1', 'Gênesis — Livro 1'), serie('p2', 'Êxodo')])
    await abrirSeries()

    const aba = corpo.querySelector('[data-testid="aba-series"]')!
    const comV = Array.from(aba.querySelectorAll('*')).filter((el) =>
      String(el.getAttribute('class') ?? '').split(/\s+/).some((c) => c.startsWith('v-')),
    )
    expect(comV).toHaveLength(0)
  })
})
