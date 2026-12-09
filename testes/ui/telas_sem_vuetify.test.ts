// estudio-base · 4.8 · Kit de interface · "Tela nova sem Vuetify": monta Início, Canais (com o diálogo de
// novo canal aberto) e Canal em cada aba, com API simulada, e confere que nenhum elemento — inclusive o
// conteúdo teleportado para o body — tem classe que comece com `v-`.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import Inicio from '../../frontend/src/telas/inicio.vue'
import Canais from '../../frontend/src/telas/canais.vue'
import LayoutCanal from '../../frontend/src/telas/canal/layout_canal.vue'

// O tsconfig.node (que inclui os testes) não tem a lib DOM.
interface El {
  textContent: string | null
  tagName: string
  click(): void
  getAttribute(n: string): string | null
  querySelectorAll(s: string): ArrayLike<El>
}
const g = globalThis as unknown as { document: { body: El & { innerHTML: string } } }
const corpo = g.document.body

const marca = { cor_principal: '#7C5CFF', cor_destaque: '#F5B700', fonte_titulos: 'Inter', logo: null }
const canal_base = {
  id: 'c1',
  nome: 'Histórias da Fé',
  publico: 'Adultos',
  feito_para_criancas: true,
  idioma: 'pt',
  marca,
  criado_em: 1,
  atualizado_em: 2,
}
const serie = {
  id: 'p1',
  titulo: 'Gênesis',
  descricao: '',
  modelo: 'llama3',
  canal_id: 'c1',
  canal_nome: 'Histórias da Fé',
  criado_em: 1,
  atualizado_em: Date.now() - 3_600_000,
}
const referencia = {
  id: 'r1',
  tipo: 'canal',
  url: 'https://www.youtube.com/@r1',
  nome: 'Canal Dark',
  idioma: 'pt',
  estado: 'estudada',
  erro: null,
  ficha_canal: null,
  criada_em: 1,
  atualizada_em: 1,
  videos: [],
  canais: [],
}
const pipeline = {
  etapas: ['roteiro', 'personagens', 'cenas', 'voz', 'render', 'montagem'].map((id) => ({
    id,
    estado: 'pendente',
    feitas: 0,
    total: 1,
  })),
}
const job = {
  id: 'j1',
  nome: 'gerar_enredo',
  gpu: null,
  prioridade: 'interativo',
  status: 'executando',
  mensagem: null,
  sugestao: null,
  referencia: null,
  progresso: 30,
}

const ROTAS: Record<string, unknown> = {
  'GET /api/canais': { canais: [{ ...canal_base, num_series: 1 }] },
  'GET /api/canais/c1': { canal: { ...canal_base, referencias: [{ id: 'r1', nome: 'Canal Dark', idioma: 'pt', estado: 'estudada' }] } },
  'GET /api/canais/c1/series': { series: [serie] },
  'GET /api/projetos': { projetos: [serie] },
  'GET /api/projetos/p1/pipeline': pipeline,
  'GET /api/referencias': { referencias: [referencia] },
  'GET /api/jobs': { jobs: [job] },
}

function mockarApi(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { method?: string }) => {
      const chave = `${init?.method ?? 'GET'} ${new URL(url).pathname}`
      const corpo_resp = ROTAS[chave]
      const status = corpo_resp === undefined ? 404 : 200
      return { ok: status === 200, status, statusText: '', json: async () => corpo_resp ?? { erro: 'não encontrado' } }
    }),
  )
}

let montados: VueWrapper[] = []
afterEach(() => {
  montados.forEach((w) => w.unmount())
  montados = []
  corpo.innerHTML = ''
  vi.unstubAllGlobals()
})

async function montarEm(caminho: string): Promise<VueWrapper> {
  mockarApi()
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/inicio', component: Inicio },
      { path: '/canais', component: Canais },
      { path: '/canais/:id/series/nova', component: { template: '<div>wizard</div>' } },
      { path: '/canais/:id', redirect: (to) => `/canais/${to.params.id}/visao-geral` },
      { path: '/canais/:id/:aba(visao-geral|series|identidade|referencias)', component: LayoutCanal },
      { path: '/projetos/:id', component: { template: '<div>projeto</div>' } },
      { path: '/descobrir', component: { template: '<div>descobrir</div>' } },
      { path: '/fila', component: { template: '<div>fila</div>' } },
    ],
  })
  await router.push(caminho)
  await router.isReady()
  const w = mount({ template: '<RouterView />' }, { attachTo: corpo as never, global: { plugins: [createPinia(), router] } })
  montados.push(w)
  await flushPromises()
  return w
}

// Elementos do body inteiro (inclui o que o Reka teleporta) com alguma classe `v-*`.
function elementos_vuetify(): string[] {
  return Array.from(corpo.querySelectorAll('[class]'))
    .filter((el) => (el.getAttribute('class') ?? '').split(/\s+/).some((c) => c.startsWith('v-')))
    .map((el) => `<${el.tagName.toLowerCase()} class="${el.getAttribute('class')}">`)
}

describe('telas novas sem Vuetify (nenhuma classe v-*)', () => {
  it('Início', async () => {
    const w = await montarEm('/inicio')
    expect(w.findAll('[data-testid="card-canal-inicio"]').length).toBeGreaterThan(0)
    expect(w.findAll('[data-testid="serie-recente"]').length).toBeGreaterThan(0)
    expect(w.findAll('[data-testid="job-inicio"]').length).toBeGreaterThan(0)
    expect(elementos_vuetify()).toEqual([])
  })

  it('Canais, com o diálogo de novo canal aberto', async () => {
    const w = await montarEm('/canais?novo=1')
    expect(w.findAll('[data-testid="card-canal"]').length).toBeGreaterThan(0)
    expect(corpo.querySelectorAll('[role="dialog"]').length).toBe(1)
    expect(elementos_vuetify()).toEqual([])
  })

  it.each(['visao-geral', 'series', 'identidade', 'referencias'])('Canal, aba %s', async (aba) => {
    const w = await montarEm(`/canais/c1/${aba}`)
    expect(w.text()).toContain('Histórias da Fé')
    expect(elementos_vuetify()).toEqual([])
  })
})
