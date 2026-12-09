// estudio-base · 4.2 · D9 · Tela Canais: cards, estados e diálogo "Novo canal", com `fetch` simulado.
// O conteúdo do Dialog (Reka) é teleportado para o body: montamos com attachTo e consultamos o body.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import Canais from '../../frontend/src/telas/canais.vue'

// O tsconfig.node (que inclui os testes) não tem a lib DOM.
interface El {
  textContent: string | null
  value: string
  disabled?: boolean
  click(): void
  dispatchEvent(e: unknown): boolean
  getAttribute(n: string): string | null
  querySelector(s: string): El | null
  querySelectorAll(s: string): ArrayLike<El>
}
const g = globalThis as unknown as { document: { body: El & { innerHTML: string } }; Event: new (t: string, o?: object) => unknown }
const corpo = g.document.body

const marca = { cor_principal: '#7C5CFF', cor_destaque: '#F5B700', fonte_titulos: 'Inter', logo: null }
const canal = (extra: Record<string, unknown> = {}) => ({
  id: 'c1',
  nome: 'Histórias da Fé',
  publico: '',
  feito_para_criancas: false,
  idioma: 'pt',
  marca,
  criado_em: 1,
  atualizado_em: 2,
  num_series: 3,
  ...extra,
})

type Corpo = { status?: number; corpo: unknown }

// `fetch` falso que responde por método + caminho e guarda as chamadas.
function mockarApi(rotas: Record<string, Corpo | (() => Corpo)>) {
  const fetchMock = vi.fn(async (url: string, init?: { method?: string }) => {
    const caminho = new URL(url).pathname
    const chave = `${init?.method ?? 'GET'} ${caminho}`
    const r = rotas[chave]
    const resp = typeof r === 'function' ? r() : (r ?? { status: 404, corpo: { erro: 'não encontrado' } })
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

async function montarTela(): Promise<{ w: VueWrapper; router: Router }> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/canais', component: Canais },
      // Igual ao router real: /canais/:id abre a aba visao-geral.
      { path: '/canais/:id', redirect: (to) => `/canais/${to.params.id}/visao-geral` },
      { path: '/canais/:id/visao-geral', component: { template: '<div>canal</div>' } },
    ],
  })
  await router.push('/canais')
  await router.isReady()
  const w = mount(Canais, { attachTo: corpo as never, global: { plugins: [createPinia(), router] } })
  montados.push(w)
  await flushPromises()
  return { w, router }
}

function digitar(el: El, valor: string): void {
  el.value = valor
  el.dispatchEvent(new g.Event('input', { bubbles: true }))
}

function botaoPorTexto(texto: string): El | undefined {
  return Array.from(corpo.querySelectorAll('button')).find((b) => b.textContent?.trim().includes(texto))
}

describe('tela Canais', () => {
  it('mostra o card com o selo "Feito para crianças", o idioma e "N séries"', async () => {
    mockarApi({ 'GET /api/canais': { corpo: { canais: [canal({ feito_para_criancas: true, num_series: 3 })] } } })
    const { w } = await montarTela()

    const card = w.get('[data-testid="card-canal"]')
    expect(card.text()).toContain('Histórias da Fé')
    expect(card.text()).toContain('Feito para crianças')
    expect(card.text()).toContain('3 séries')
    expect(card.text()).toContain('Português')
    expect(card.attributes('href')).toBe('/canais/c1')
    // Sem logo: as iniciais aparecem sobre a cor principal.
    expect(card.text()).toContain('HF')
  })

  it('estado vazio mostra "Criar primeiro canal"', async () => {
    mockarApi({ 'GET /api/canais': { corpo: { canais: [] } } })
    const { w } = await montarTela()
    expect(w.text()).toContain('Criar primeiro canal')
    expect(w.find('[data-testid="card-canal"]').exists()).toBe(false)
  })

  it('erro ao carregar mostra a mensagem e "Tentar de novo"', async () => {
    mockarApi({ 'GET /api/canais': { status: 500, corpo: { erro: 'falhou' } } })
    const { w } = await montarTela()
    expect(w.text()).toContain('Tentar de novo')
  })

  it('Criar canal pela tela: envia os campos e abre o canal novo', async () => {
    const fetchMock = mockarApi({
      'GET /api/canais': { corpo: { canais: [] } },
      'POST /api/canais': { status: 201, corpo: { canal: canal({ id: 'k9', nome: 'Gangoy Kids', feito_para_criancas: true }) } },
    })
    const { router } = await montarTela()

    botaoPorTexto('Novo canal')!.click()
    await flushPromises()
    expect(corpo.querySelector('[role="dialog"]')).not.toBeNull()

    const criar = () => botaoPorTexto('Criar canal')!
    expect(criar().disabled).toBe(true)

    digitar(corpo.querySelector('#canal-nome')!, 'Gangoy Kids')
    corpo.querySelector('[role="dialog"] [role="switch"]')!.click()
    await flushPromises()
    expect(criar().disabled).toBe(false)

    criar().click()
    await flushPromises()

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST') as unknown as [string, { body: string }]
    expect(post).toBeDefined()
    expect(JSON.parse(post[1].body)).toMatchObject({ nome: 'Gangoy Kids', feito_para_criancas: true, idioma: 'pt' })
    expect(router.currentRoute.value.path).toBe('/canais/k9/visao-geral')
  })

  it('erro da API (409) aparece dentro do diálogo', async () => {
    mockarApi({
      'GET /api/canais': { corpo: { canais: [] } },
      'POST /api/canais': { status: 409, corpo: { erro: 'Já existe um canal com esse nome.' } },
    })
    const { router } = await montarTela()

    botaoPorTexto('Criar primeiro canal')!.click()
    await flushPromises()
    digitar(corpo.querySelector('#canal-nome')!, 'Repetido')
    await flushPromises()
    botaoPorTexto('Criar canal')!.click()
    await flushPromises()

    expect(corpo.querySelector('[role="dialog"]')?.textContent).toContain('Já existe um canal com esse nome.')
    expect(router.currentRoute.value.path).toBe('/canais')
  })

  it('não usa componentes do Vuetify (nenhuma classe v-*)', async () => {
    mockarApi({ 'GET /api/canais': { corpo: { canais: [canal()] } } })
    const { w } = await montarTela()
    botaoPorTexto('Novo canal')!.click()
    await flushPromises()
    const comV = Array.from(corpo.querySelectorAll('[class]')).filter((el) =>
      (el.getAttribute('class') ?? '').split(/\s+/).some((c) => c.startsWith('v-')),
    )
    expect(comV).toHaveLength(0)
    expect(w.html()).not.toMatch(/class="[^"]*\bv-/)
  })
})
