// estudio-base · 4.3 · D6/D9 · Tela Canal: cabeçalho com a marca, abas na URL, aba Visão geral e aba
// Identidade (salvar marca, prévia ao vivo e envio de logo), com `fetch` simulado e router em memória.
// Select e Switch (Reka) são acionados como no navegador: Enter abre o Select, o clique escolhe a opção.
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
  nome: 'Histórias da Fé',
  publico: 'Adultos',
  feito_para_criancas: true,
  idioma: 'pt',
  marca,
  criado_em: 1,
  atualizado_em: 2,
  referencias: [],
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

function digitar(el: El, valor: string): void {
  el.value = valor
  el.dispatchEvent(new g.Event('input', { bubbles: true }))
}

function botaoPorTexto(texto: string): El | undefined {
  return Array.from(corpo.querySelectorAll('button')).find((b) => b.textContent?.trim().includes(texto))
}

async function escolherNoSelect(trigger: El, opcao: string): Promise<void> {
  trigger.focus()
  trigger.dispatchEvent(new g.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  await flushPromises()
  const item = Array.from(corpo.querySelectorAll('[role="option"]')).find((o) => o.textContent?.trim() === opcao)
  if (!item) throw new Error(`opção ${opcao} não apareceu`)
  item.click()
  await flushPromises()
}

describe('tela Canal', () => {
  it('cabeçalho com nome, idioma e selo infantil; a aba da URL fica selecionada', async () => {
    mockarApi({ 'GET /api/canais/c1': { corpo: { canal: canal() } } })
    await montarTela('/canais/c1/identidade')

    const cab = q('[data-testid="cabecalho-canal"]')
    expect(cab.textContent).toContain('Histórias da Fé')
    expect(cab.textContent).toContain('Português')
    expect(cab.textContent).toContain('Feito para crianças')

    const selecionada = q('[role="tab"][aria-selected="true"]')
    expect(selecionada.textContent?.trim()).toBe('Identidade')
    expect(corpo.querySelector('[data-testid="aba-identidade"]')).not.toBeNull()
  })

  it('clicar em "Séries" muda a rota para /canais/c1/series', async () => {
    mockarApi({
      'GET /api/canais/c1': { corpo: { canal: canal() } },
      'GET /api/canais/c1/series': { corpo: { series: [] } },
    })
    const { router } = await montarTela('/canais/c1/identidade')

    const abaSeries = Array.from(corpo.querySelectorAll('[role="tab"]')).find((t) => t.textContent?.trim() === 'Séries')!
    abaSeries.click()
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/canais/c1/series')
    expect(q('[role="tab"][aria-selected="true"]').textContent?.trim()).toBe('Séries')
    expect(corpo.querySelector('[data-testid="aba-series"]')).not.toBeNull()
  })

  it('Salvar identidade: troca cor e fonte, o PUT recebe a marca nova e a prévia e o cabeçalho usam as duas', async () => {
    const fetchMock = mockarApi({
      'GET /api/canais/c1': { corpo: { canal: canal() } },
      'PUT /api/canais/c1': (init) => {
        const dados = JSON.parse(String(init?.body)) as { marca: Record<string, string> }
        return { corpo: { canal: { ...canal(), marca: { ...marca, ...dados.marca } } } }
      },
    })
    await montarTela('/canais/c1/identidade')

    const salvar = () => botaoPorTexto('Salvar')!
    expect(salvar().disabled).toBe(true)

    digitar(q('#identidade-cor-principal'), '#c0392b')
    await escolherNoSelect(q('#identidade-fonte'), 'Cinzel')
    expect(salvar().disabled).toBe(false)

    // Prévia ao vivo, antes de salvar.
    const previa = q('[data-testid="previa-nome"]').getAttribute('style') ?? ''
    expect(previa).toContain('Cinzel')
    expect(q('[data-testid="previa-faixa"]').getAttribute('style') ?? '').toMatch(/#c0392b|rgb\(192, 57, 43\)/i)

    salvar().click()
    await flushPromises()

    const put = (fetchMock.mock.calls as unknown as Chamada[]).find(([u, i]) => i?.method === 'PUT' && u.endsWith('/api/canais/c1'))
    expect(put).toBeDefined()
    expect(JSON.parse(String(put![1]!.body))).toMatchObject({
      nome: 'Histórias da Fé',
      publico: 'Adultos',
      idioma: 'pt',
      feito_para_criancas: true,
      marca: { cor_principal: '#C0392B', cor_destaque: '#F5B700', fonte_titulos: 'Cinzel' },
    })
    expect(corpo.textContent).toContain('Identidade salva')

    // O cabeçalho do canal passa a usar a cor e a fonte salvas.
    expect(q('[data-testid="nome-canal"]').getAttribute('style') ?? '').toContain('Cinzel')
    expect(q('[data-testid="faixa-canal"]').getAttribute('style') ?? '').toMatch(/#c0392b|rgb\(192, 57, 43\)/i)
    expect(salvar().disabled).toBe(true)
  })

  it('enviar logo chama PUT /api/canais/c1/logo com o arquivo e mostra a prévia', async () => {
    const fetchMock = mockarApi({
      'GET /api/canais/c1': { corpo: { canal: canal() } },
      'PUT /api/canais/c1/logo': { corpo: { canal: canal({ marca: { ...marca, logo: 'canais/c1/logo.png' }, atualizado_em: 9 }) } },
    })
    await montarTela('/canais/c1/identidade')

    const arquivo = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'logo.png', { type: 'image/png' })
    const input = q('input[type="file"]')
    expect(input.getAttribute('accept')).toContain('image/png')
    Object.defineProperty(input, 'files', { value: [arquivo], configurable: true })
    input.dispatchEvent(new g.Event('change', { bubbles: true }))
    await flushPromises()

    const put = (fetchMock.mock.calls as unknown as Chamada[]).find(([u, i]) => i?.method === 'PUT' && u.endsWith('/logo'))
    expect(put).toBeDefined()
    expect(put![1]!.body).toBe(arquivo)
    expect(q('[data-testid="previa-logo"]').getAttribute('src')).toContain('/api/canais/c1/logo')
  })

  it('erro ao enviar o logo aparece perto do botão', async () => {
    mockarApi({
      'GET /api/canais/c1': { corpo: { canal: canal() } },
      'PUT /api/canais/c1/logo': { status: 400, corpo: { erro: 'Logo precisa ser PNG, JPEG ou WebP.' } },
    })
    await montarTela('/canais/c1/identidade')
    const input = q('input[type="file"]')
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'a.gif', { type: 'image/gif' })], configurable: true })
    input.dispatchEvent(new g.Event('change', { bubbles: true }))
    await flushPromises()
    expect(q('[data-testid="erro-logo"]').textContent).toContain('PNG, JPEG ou WebP')
  })

  it('Visão geral: números e séries recentes com link para o projeto', async () => {
    const agora = Date.now()
    const serie = (id: string, titulo: string, t: number) => ({ id, titulo, criado_em: t, atualizado_em: t })
    mockarApi({
      'GET /api/canais/c1': { corpo: { canal: canal() } },
      'GET /api/canais/c1/series': {
        corpo: { series: [serie('p1', 'Gênesis', agora - 3_600_000), serie('p2', 'Êxodo', agora - 86_400_000 * 2)] },
      },
    })
    await montarTela('/canais/c1/visao-geral')

    expect(q('[data-testid="num-series"]').textContent).toContain('2')
    const links = Array.from(corpo.querySelectorAll('[data-testid="serie-recente"]'))
    expect(links).toHaveLength(2)
    expect(links[0].getAttribute('href')).toBe('/projetos/p1')
    expect(links[0].textContent).toContain('Gênesis')
  })

  it('Visão geral vazia oferece "Criar primeira série"', async () => {
    mockarApi({
      'GET /api/canais/c1': { corpo: { canal: canal() } },
      'GET /api/canais/c1/series': { corpo: { series: [] } },
    })
    const { router } = await montarTela('/canais/c1/visao-geral')
    const botao = Array.from(corpo.querySelectorAll('a, button')).find((b) => b.textContent?.includes('Criar primeira série'))!
    expect(botao).toBeDefined()
    botao.click()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/canais/c1/series/nova')
  })

  it('canal inexistente mostra "Canal não encontrado" e link para Canais', async () => {
    mockarApi({})
    await montarTela('/canais/zz/visao-geral')
    expect(corpo.textContent).toContain('Canal não encontrado')
    const link = Array.from(corpo.querySelectorAll('a')).find((a) => a.getAttribute('href') === '/canais')
    expect(link).toBeDefined()
  })

  it('não usa componentes do Vuetify (nenhuma classe v-*)', async () => {
    mockarApi({ 'GET /api/canais/c1': { corpo: { canal: canal() } } })
    await montarTela('/canais/c1/identidade')
    const comV = Array.from(corpo.querySelectorAll('[class]')).filter((el) =>
      (el.getAttribute('class') ?? '').split(/\s+/).some((c) => c.startsWith('v-')),
    )
    expect(comV).toHaveLength(0)
  })
})
