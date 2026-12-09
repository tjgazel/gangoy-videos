// estudio-base · 4.6 · D9 · Aba Referências do canal (spec ui-estudio, "Tela Canal", cenário "Vincular
// referência pela aba"): lista das vinculadas, Dialog "Escolher na biblioteca" com checkbox por referência
// e "Salvar" chamando PUT /api/canais/:id/referencias. `fetch` simulado e router em memória; o Dialog
// (Reka) é teleportado para o body.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import LayoutCanal from '../../frontend/src/telas/canal/layout_canal.vue'

// O tsconfig.node (que inclui os testes) não tem a lib DOM.
interface El {
  textContent: string | null
  value: string
  disabled?: boolean
  click(): void
  focus(): void
  dispatchEvent(e: unknown): boolean
  getAttribute(n: string): string | null
  querySelector(s: string): El | null
  querySelectorAll(s: string): ArrayLike<El>
}
const g = globalThis as unknown as {
  document: { body: El & { innerHTML: string } }
  Event: new (t: string, o?: object) => unknown
  KeyboardEvent: new (t: string, o?: object) => unknown
}
const corpo = g.document.body

const marca = { cor_principal: '#7C5CFF', cor_destaque: '#F5B700', fonte_titulos: 'Inter', logo: null }
const canal = (extra: Record<string, unknown> = {}) => ({
  id: 'c1',
  nome: 'Gangoy Mistérios',
  publico: 'Adultos',
  feito_para_criancas: true,
  idioma: 'pt',
  marca,
  criado_em: 1,
  atualizado_em: 2,
  referencias: [] as unknown[],
  ...extra,
})

type Corpo = { status?: number; corpo: unknown }
type Chamada = [string, { method?: string; body?: unknown } | undefined]

// `fetch` falso que responde por método + caminho e guarda as chamadas.
function mockarApi(rotas: Record<string, Corpo | ((init?: { body?: unknown }) => Corpo)>) {
  const fetchMock = vi.fn(async (url: string, init?: { method?: string; body?: unknown }) => {
    const caminho = new URL(url).pathname
    const chave = `${init?.method ?? 'GET'} ${caminho}`
    const r = rotas[chave]
    const resp = typeof r === 'function' ? r(init) : (r ?? { status: 404, corpo: { erro: 'Canal não encontrado.' } })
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

async function montarTela(caminho: string): Promise<{ w: VueWrapper; router: Router }> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/canais', component: { template: '<div>lista</div>' } },
      { path: '/descobrir', component: { template: '<div>descobrir</div>' } },
      { path: '/canais/:id/series/nova', component: { template: '<div>wizard</div>' } },
      { path: '/canais/:id/:aba(visao-geral|series|identidade|referencias)', name: 'canal', component: LayoutCanal },
      { path: '/projetos/:id', component: { template: '<div>projeto</div>' } },
    ],
  })
  await router.push(caminho)
  await router.isReady()
  const w = mount({ template: '<RouterView />' }, { attachTo: corpo as never, global: { plugins: [createPinia(), router] } })
  montados.push(w)
  await flushPromises()
  return { w, router }
}

function q(seletor: string): El {
  const el = corpo.querySelector(seletor)
  if (!el) throw new Error(`não achei ${seletor}`)
  return el
}

function botaoPorTexto(texto: string): El | undefined {
  return Array.from(corpo.querySelectorAll('button')).find((b) => b.textContent?.trim().includes(texto))
}

const ref_bib = (id: string, nome: string, estado = 'estudada') => ({
  id,
  tipo: 'canal',
  url: `https://www.youtube.com/@${id}`,
  nome,
  idioma: 'pt',
  estado,
  erro: null,
  ficha_canal: null,
  criada_em: 1,
  atualizada_em: 1,
  videos: [],
  canais: [],
})
const vinculada = (id: string, nome: string) => ({ id, nome, idioma: 'pt', estado: 'estudada' })

describe('aba Referências do canal', () => {
  it('Vincular referência pela aba: marcar na biblioteca → PUT com a nova e ela aparece na aba', async () => {
    const fetchMock = mockarApi({
      'GET /api/canais/c1': { corpo: { canal: canal({ referencias: [vinculada('r1', 'Canal Dark')] }) } },
      'GET /api/referencias': { corpo: { referencias: [ref_bib('r1', 'Canal Dark'), ref_bib('r2', 'Mistérios BR')] } },
      'PUT /api/canais/c1/referencias': (init) => {
        const { ids } = JSON.parse(String(init?.body)) as { ids: string[] }
        const nomes: Record<string, string> = { r1: 'Canal Dark', r2: 'Mistérios BR' }
        return { corpo: { canal: canal({ referencias: ids.map((i) => vinculada(i, nomes[i])) }) } }
      },
    })
    await montarTela('/canais/c1/referencias')

    const aba = q('[data-testid="aba-referencias"]')
    expect(aba.textContent).toContain('Canal Dark')
    expect(aba.textContent).not.toContain('Mistérios BR')
    expect(corpo.querySelector('[data-testid="aba-em-breve"]')).toBeNull()

    botaoPorTexto('Escolher na biblioteca')!.click()
    await flushPromises()
    const dialogo = q('[role="dialog"]')
    const r1 = dialogo.querySelector('[data-testid="escolher-r1"]') as unknown as El & { checked: boolean }
    const r2 = dialogo.querySelector('[data-testid="escolher-r2"]') as unknown as El & { checked: boolean }
    expect(r1.checked).toBe(true) // já vinculada
    expect(r2.checked).toBe(false)
    r2.click()
    await flushPromises()
    botaoPorTexto('Salvar')!.click()
    await flushPromises()

    const put = (fetchMock.mock.calls as unknown as Chamada[]).find(([, init]) => init?.method === 'PUT')
    expect(put).toBeDefined()
    expect((JSON.parse(String(put![1]!.body)) as { ids: string[] }).ids.sort()).toEqual(['r1', 'r2'])
    expect(corpo.querySelector('[role="dialog"]')).toBeNull()
    expect(q('[data-testid="aba-referencias"]').textContent).toContain('Mistérios BR')
  })

  it('sem vínculos explica para que servem; biblioteca vazia leva a Descobrir', async () => {
    mockarApi({
      'GET /api/canais/c1': { corpo: { canal: canal() } },
      'GET /api/referencias': { corpo: { referencias: [] } },
    })
    await montarTela('/canais/c1/referencias')
    expect(q('[data-testid="aba-referencias"]').textContent).toContain('formato')

    botaoPorTexto('Escolher na biblioteca')!.click()
    await flushPromises()
    const link = q('[role="dialog"] a[href="/descobrir"]')
    expect(link.textContent).toContain('Descobrir')
  })
})
