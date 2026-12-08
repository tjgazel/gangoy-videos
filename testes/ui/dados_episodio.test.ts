// Dados do episódio: resumo, páginas, vozes, memória e conclusão num só componente.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { criar_vuetify } from '../../frontend/src/vuetify'

const api = vi.hoisted(() => ({
  listar_vozes: vi.fn().mockResolvedValue([]),
  uso_vozes: vi.fn().mockResolvedValue([]),
  atualizar_projeto: vi.fn(),
  atualizar_voz_personagem: vi.fn(),
  concluir_episodio: vi.fn(),
  reabrir_episodio: vi.fn(),
  salvar_memoria: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)

import DadosEpisodio from '../../frontend/src/componentes/projeto/dados_episodio.vue'
import SeletorVoz from '../../frontend/src/componentes/voz/seletor_voz.vue'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'

const VOZ = { id: 'v1', nome: 'Voz 1', genero: 'feminino' }
const cena = (ordem: number, falante = 'narrador') => ({ ordem, episodio: 1, texto_fala: 'x', falante })
const episodio = (extra: Record<string, unknown> = {}) => ({
  numero: 1, titulo: 'Começo', resumo: 'Resumo do ep.', cenas: 2, duracao_s: 8, estado: 'pronto',
  paginas: '3–5', momentos: [], concluido: false, memoria: null, final: { existe: true, desatualizado: false },
  ...extra,
})

async function montar(opcoes: { ep?: Record<string, unknown>; cenas?: unknown[]; seguinte?: boolean; modo_voz?: string } = {}) {
  api.listar_vozes.mockResolvedValue([VOZ])
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useProjetoAtualStore()
  store.id = 'p1'
  store.projeto = { id: 'p1', titulo: 'Lenda', modo_voz: opcoes.modo_voz } as never
  store.personagens = [{ id: 'l', nome: 'Lia' }] as never
  store.recarregar = vi.fn().mockResolvedValue(undefined)
  const wrapper = mount(DadosEpisodio, {
    props: {
      projeto_id: 'p1',
      episodio: episodio(opcoes.ep) as never,
      cenas_do_ep: (opcoes.cenas ?? [cena(1), cena(2, 'Lia')]) as never,
      seguinte_tem_cenas: opcoes.seguinte ?? false,
    },
    global: { plugins: [criar_vuetify(), pinia] },
  })
  await flushPromises()
  return wrapper
}
const rotulos = (w: Awaited<ReturnType<typeof montar>>) =>
  w.findAllComponents(SeletorVoz).map((s) => (s.props() as { label: string }).label)

describe('dados_episodio', () => {
  it('mostra o resumo e as páginas do documento', async () => {
    const w = await montar()
    expect(w.text()).toContain('Resumo do ep.')
    expect(w.text()).toContain('Páginas 3–5')
    w.unmount()
  })

  it('Concluir bloqueado: sem vídeo final, desabilitado com o motivo', async () => {
    const w = await montar({ ep: { final: { existe: false, desatualizado: false } } })
    expect(w.find('[data-testid="concluir-episodio"]').attributes('disabled')).toBeDefined()
    expect(w.find('[data-testid="motivo-concluir"]').text()).toContain('Exporte o vídeo final do episódio')
    w.unmount()
  })

  it('Concluir habilitado com final em dia: chama concluir_episodio e emite `alterado`', async () => {
    api.concluir_episodio.mockResolvedValue({})
    const w = await montar()
    const botao = w.find('[data-testid="concluir-episodio"]')
    expect(botao.attributes('disabled')).toBeUndefined()
    await botao.trigger('click')
    await flushPromises()
    expect(api.concluir_episodio).toHaveBeenCalledWith('p1', 1)
    expect(w.emitted('alterado')).toHaveLength(1)
    w.unmount()
  })

  it('Reabrir: habilitado sem cenas no seguinte; desabilitado com cenas', async () => {
    api.reabrir_episodio.mockResolvedValue({})
    const livre = await montar({ ep: { concluido: true }, seguinte: false })
    const botao = livre.find('[data-testid="reabrir-episodio"]')
    expect(botao.attributes('disabled')).toBeUndefined()
    await botao.trigger('click')
    await flushPromises()
    expect(api.reabrir_episodio).toHaveBeenCalledWith('p1', 1)
    expect(livre.emitted('alterado')).toHaveLength(1)
    livre.unmount()
    const preso = await montar({ ep: { concluido: true }, seguinte: true })
    expect(preso.find('[data-testid="reabrir-episodio"]').attributes('disabled')).toBeDefined()
    preso.unmount()
  })

  it('Vozes, modo narrado: só o Narrador', async () => {
    const w = await montar({ modo_voz: 'narrado', cenas: [cena(1, 'Lia')] })
    expect(rotulos(w)).toEqual(['Narrador'])
    w.unmount()
  })

  it('Vozes, modo personagens: Narrador e Lia', async () => {
    const w = await montar({ modo_voz: 'personagens' })
    expect(rotulos(w)).toEqual(['Narrador', 'Lia'])
    w.unmount()
  })

  it('Memória: visível só quando concluído', async () => {
    const aberto = await montar()
    expect(aberto.find('[data-testid="memoria-episodio"]').exists()).toBe(false)
    aberto.unmount()
    const concluido = await montar({ ep: { concluido: true, memoria: 'texto' } })
    expect(concluido.find('[data-testid="memoria-episodio"]').exists()).toBe(true)
    concluido.unmount()
  })
})
