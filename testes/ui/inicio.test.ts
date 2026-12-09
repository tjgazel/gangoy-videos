// estudio-base · 4.7 · D9 · Tela Início: canais, séries recentes (com o canal de cada uma, máx. 6, pela
// última atualização) e jobs na fila; sem canais, o estado vazio leva à criação de canal (/canais?novo=1).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import Inicio from '../../frontend/src/telas/inicio.vue'
import Canais from '../../frontend/src/telas/canais.vue'

// O tsconfig.node (que inclui os testes) não tem a lib DOM.
interface El {
  textContent: string | null
  click(): void
  getAttribute(n: string): string | null
  querySelector(s: string): El | null
  querySelectorAll(s: string): ArrayLike<El>
}
const g = globalThis as unknown as { document: { body: El & { innerHTML: string } } }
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
const serie = (id: string, atualizado_em: number, canal_nome: string | null = 'Histórias da Fé') => ({
  id,
  titulo: `Série ${id}`,
  canal_id: canal_nome ? 'c1' : null,
  canal_nome,
  criado_em: 1,
  atualizado_em,
})
const job = (extra: Record<string, unknown> = {}) => ({
  id: 'j1',
  nome: 'gerar_enredo',
  gpu: null,
  prioridade: 'interativo',
  status: 'executando',
  mensagem: null,
  sugestao: null,
  referencia: null,
  progresso: 40,
  ...extra,
})

type Corpo = { status?: number; corpo: unknown }

function mockarApi(rotas: Record<string, Corpo>) {
  const fetchMock = vi.fn(async (url: string, init?: { method?: string }) => {
    const caminho = new URL(url).pathname
    const r = rotas[`${init?.method ?? 'GET'} ${caminho}`] ?? { status: 404, corpo: { erro: 'não encontrado' } }
    const status = r.status ?? 200
    return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => r.corpo }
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

function criarRouter(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/inicio', component: Inicio },
      { path: '/canais', component: Canais },
      { path: '/canais/:id', component: { template: '<div>canal</div>' } },
      { path: '/projetos/:id', component: { template: '<div>projeto</div>' } },
      { path: '/fila', component: { template: '<div>fila</div>' } },
    ],
  })
}

async function montarEm(caminho: string, componente: object): Promise<{ w: VueWrapper; router: Router }> {
  const router = criarRouter()
  await router.push(caminho)
  await router.isReady()
  const w = mount(componente, { attachTo: corpo as never, global: { plugins: [createPinia(), router] } })
  montados.push(w)
  await flushPromises()
  return { w, router }
}

describe('tela Início', () => {
  it('Início vazio: sem canais mostra o estado vazio, e o botão leva à criação de canal', async () => {
    mockarApi({
      'GET /api/canais': { corpo: { canais: [] } },
      'GET /api/projetos': { corpo: { projetos: [] } },
      'GET /api/jobs': { corpo: { jobs: [] } },
    })
    const { w, router } = await montarEm('/inicio', Inicio)

    expect(w.find('[data-testid="inicio-vazio"]').exists()).toBe(true)
    expect(w.find('[data-testid="card-canal-inicio"]').exists()).toBe(false)
    const botao = w.get('[data-testid="criar-primeiro-canal"]')
    expect(botao.text()).toContain('Criar primeiro canal')

    await botao.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/canais')
    expect(router.currentRoute.value.query.novo).toBe('1')
  })

  it('/canais?novo=1 abre o diálogo de novo canal', async () => {
    mockarApi({ 'GET /api/canais': { corpo: { canais: [] } } })
    await montarEm('/canais?novo=1', Canais)
    expect(corpo.querySelector('[role="dialog"]')).not.toBeNull()
    expect(corpo.querySelector('#canal-nome')).not.toBeNull()
  })

  it('mostra os canais com nome, nº de séries e link; "Ver todos" vai para /canais', async () => {
    mockarApi({
      'GET /api/canais': { corpo: { canais: [canal(), canal({ id: 'c2', nome: 'Kids', num_series: 1 })] } },
      'GET /api/projetos': { corpo: { projetos: [] } },
      'GET /api/jobs': { corpo: { jobs: [] } },
    })
    const { w } = await montarEm('/inicio', Inicio)

    const cards = w.findAll('[data-testid="card-canal-inicio"]')
    expect(cards).toHaveLength(2)
    expect(cards[0].text()).toContain('Histórias da Fé')
    expect(cards[0].text()).toContain('3 séries')
    expect(cards[0].text()).toContain('HF')
    expect(cards[0].attributes('href')).toBe('/canais/c1')
    expect(cards[1].text()).toContain('1 série')
    expect(w.get('[data-testid="ver-todos-canais"]').attributes('href')).toBe('/canais')
  })

  it('séries recentes: até 6, da mais recente para a mais antiga, com o nome do canal', async () => {
    const projetos = [
      serie('a', 10),
      serie('b', 70),
      serie('c', 30),
      serie('d', 50, 'Kids'),
      serie('e', 20),
      serie('f', 60),
      serie('g', 40),
      serie('h', 5, null),
    ]
    mockarApi({
      'GET /api/canais': { corpo: { canais: [canal()] } },
      'GET /api/projetos': { corpo: { projetos } },
      'GET /api/jobs': { corpo: { jobs: [] } },
    })
    const { w } = await montarEm('/inicio', Inicio)

    const itens = w.findAll('[data-testid="serie-recente"]')
    expect(itens).toHaveLength(6)
    expect(itens.map((i) => i.attributes('href'))).toEqual([
      '/projetos/b',
      '/projetos/f',
      '/projetos/d',
      '/projetos/g',
      '/projetos/c',
      '/projetos/e',
    ])
    expect(itens[0].text()).toContain('Série b')
    expect(itens[0].text()).toContain('Histórias da Fé')
    expect(itens[2].text()).toContain('Kids')
  })

  it('Na fila: jobs executando e pendentes com rótulo, estado e progresso; link "Abrir fila"', async () => {
    mockarApi({
      'GET /api/canais': { corpo: { canais: [canal()] } },
      'GET /api/projetos': { corpo: { projetos: [] } },
      'GET /api/jobs': {
        corpo: {
          jobs: [
            job(),
            job({ id: 'j2', nome: 'render_imagem', status: 'pendente', progresso: 0 }),
            job({ id: 'j3', nome: 'exportar', status: 'concluido', progresso: 100 }),
          ],
        },
      },
    })
    const { w } = await montarEm('/inicio', Inicio)

    const itens = w.findAll('[data-testid="job-inicio"]')
    expect(itens).toHaveLength(2)
    expect(itens[0].text()).toContain('Gerando roteiro')
    expect(itens[0].text()).toContain('Executando')
    expect(itens[0].text()).toContain('40%')
    expect(itens[1].text()).toContain('Gerando imagem')
    expect(itens[1].text()).toContain('Na fila')
    expect(w.text()).not.toContain('Exportando vídeo')
    expect(w.get('[data-testid="abrir-fila"]').attributes('href')).toBe('/fila')
  })

  it('sem jobs: "Nada na fila"', async () => {
    mockarApi({
      'GET /api/canais': { corpo: { canais: [canal()] } },
      'GET /api/projetos': { corpo: { projetos: [] } },
      'GET /api/jobs': { corpo: { jobs: [] } },
    })
    const { w } = await montarEm('/inicio', Inicio)
    expect(w.text()).toContain('Nada na fila')
  })
})
