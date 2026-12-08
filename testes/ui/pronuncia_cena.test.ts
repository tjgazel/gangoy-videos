// vozes-gratis · 4.3 · aviso de pronúncia no card da cena e filtro "Só pronúncia a revisar" na lista do episódio.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { criar_vuetify } from '../../frontend/src/vuetify'

const api = vi.hoisted(() => ({
  listar_episodios: vi.fn(),
  custo_voz: vi.fn(async () => null),
  listar_pacotes_movimento: vi.fn().mockResolvedValue([]),
  gerar_episodio: vi.fn(),
  concluir_episodio: vi.fn(),
  reabrir_episodio: vi.fn(),
  obter_montagem: vi.fn().mockResolvedValue({ episodios: [], cenas: [], final: { presente: false } }),
  exportar_mp4: vi.fn(),
  ErroApi: class ErroApi extends Error {},
  listar_vozes: vi.fn().mockResolvedValue([]),
  uso_vozes: vi.fn().mockResolvedValue([]),
  atualizar_projeto: vi.fn(),
  atualizar_voz_personagem: vi.fn(),
  obter_estado_voz: vi.fn(),
  obter_estado_render: vi.fn(),
  editar_cena: vi.fn(),
  gerar_voz_cena: vi.fn(),
  renderizar_cena: vi.fn(),
  gerar_video_cena: vi.fn(),
  gerar_pendente_episodio: vi.fn(),
  obter_previa_episodio: vi.fn(),
  completar_traducoes: vi.fn().mockResolvedValue({ jobs: [] }),
  traduzir_campo: vi.fn(),
  gerar_midia_cena: vi.fn(),
  url_midia: vi.fn((id: string, c: string) => `/midia/${id}/${c}`),
}))
vi.mock('../../frontend/src/api', () => api)
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: 'p1', n: '1' } }), useRouter: () => ({ push: vi.fn() }) }))

import EditarEpisodio from '../../frontend/src/telas/projeto/editar_episodio.vue'
import CardCenaEdicao from '../../frontend/src/componentes/projeto/card_cena_edicao.vue'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'

type Pronuncia = { estado: 'ok' | 'revisar' | 'nao_verificada' | null; semelhanca?: number; trecho?: { esperado: string; ouvido: string } | null }
const cena = (ordem: number, p: Pronuncia = { estado: null }) => ({
  id: `c${ordem}`, projeto_id: 'p1', ordem, episodio: 1, texto_fala: `fala ${ordem}`, falante: 'narrador',
  prompt_visual: `visual ${ordem}`, descricao: `d${ordem}`, duracao_s: 4, seed: '1', criado_em: 0,
  pronuncia_estado: p.estado, pronuncia_semelhanca: p.semelhanca ?? null, pronuncia_trecho: p.trecho ?? null, pronuncia_em: p.estado ? 1 : null,
})
const estado_ok = { voz: 'pronta', imagem: 'pronta', video: 'pronta' }
const revisar: Pronuncia = { estado: 'revisar', semelhanca: 0.6, trecho: { esperado: 'voou', ouvido: 'vou' } }

function montar_card(c: ReturnType<typeof cena>) {
  return mount(CardCenaEdicao, {
    props: { cena: c, falantes: ['narrador'], imagem_url: null, estado: estado_ok } as never,
    global: { plugins: [criar_vuetify(), createPinia()] },
  })
}

describe('aviso de pronúncia no card da cena', () => {
  it('cena a revisar mostra o aviso, a semelhança em % e o trecho divergente', () => {
    const w = montar_card(cena(1, revisar))
    const aviso = w.find('[data-testid="pronuncia-cena"]')
    expect(aviso.exists()).toBe(true)
    expect(aviso.text()).toContain('Pronúncia a revisar')
    expect(aviso.text()).toContain('60%')
    expect(aviso.text()).toContain('"voou" → "vou"')
    w.unmount()
  })

  it('não verificada mostra o aviso discreto; sem checagem não mostra nada', () => {
    const w1 = montar_card(cena(1, { estado: 'nao_verificada' }))
    expect(w1.find('[data-testid="pronuncia-cena"]').text()).toContain('Pronúncia não verificada')
    w1.unmount()
    const w2 = montar_card(cena(1))
    expect(w2.find('[data-testid="pronuncia-cena"]').exists()).toBe(false)
    w2.unmount()
  })

  it('ok mostra só o ícone discreto, sem o texto de revisão', () => {
    const w = montar_card(cena(1, { estado: 'ok', semelhanca: 0.95 }))
    const aviso = w.find('[data-testid="pronuncia-cena"]')
    expect(aviso.exists()).toBe(true)
    expect(aviso.text()).not.toContain('revisar')
    w.unmount()
  })
})

async function montar_tela(cenas: unknown[]) {
  api.listar_episodios.mockResolvedValue({
    plano_aprovado: true,
    episodios: [{ numero: 1, titulo: 'Começo', resumo: '', cenas: cenas.length, duracao_s: 40, estado: 'pronto', concluido: false, final: { existe: false, desatualizado: false } }],
  })
  api.obter_estado_voz.mockResolvedValue({ alias: 'p1', cenas: [] })
  api.obter_estado_render.mockResolvedValue({ alias: 'p1', cenas: [], final: { presente: false, caminho: null, tamanho_bytes: null } })
  api.obter_previa_episodio.mockResolvedValue({ cenas: [] })
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useProjetoAtualStore()
  store.id = 'p1'
  store.projeto = { id: 'p1', titulo: 'Lenda' } as never
  store.cenas = cenas as never
  store.personagens = [] as never
  store.recarregar = vi.fn().mockResolvedValue(undefined)
  const wrapper = mount(EditarEpisodio, { global: { plugins: [criar_vuetify(), pinia] } })
  await flushPromises()
  return wrapper
}

describe('filtro "Só pronúncia a revisar" na lista de cenas', () => {
  it('com 10 cenas e 2 a revisar, ligar o filtro mostra só as 2', async () => {
    const cenas = Array.from({ length: 10 }, (_, i) => cena(i + 1, i === 2 || i === 6 ? revisar : { estado: 'ok', semelhanca: 0.9 }))
    const wrapper = await montar_tela(cenas)
    expect(wrapper.findAllComponents(CardCenaEdicao)).toHaveLength(10)
    const filtro = wrapper.find('[data-testid="filtro-pronuncia"]')
    expect(filtro.exists()).toBe(true)
    expect(filtro.text()).toContain('Só pronúncia a revisar')
    expect(filtro.text()).toContain('2')
    await filtro.find('input').setValue(true)
    await flushPromises()
    const cards = wrapper.findAllComponents(CardCenaEdicao) as unknown as { props: (k: string) => { ordem: number } }[]
    expect(cards.map((c) => c.props('cena').ordem)).toEqual([3, 7])
    wrapper.unmount()
  })

  it('sem cenas a revisar, o filtro fica oculto', async () => {
    const wrapper = await montar_tela([cena(1, { estado: 'ok' }), cena(2)])
    expect(wrapper.find('[data-testid="filtro-pronuncia"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
