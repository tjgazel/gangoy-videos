// cards_visual: quatro visuais clicáveis, destaque do escolhido e "Baixar agora" do que falta.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

const api = vi.hoisted(() => ({
  listar_visuais: vi.fn(),
  instalar_modelo: vi.fn(),
  instalar_pacote_movimento: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)
// Store reativa: o teste empurra eventos de progresso como o SSE faria.
const fila_mock = vi.hoisted(() => ({ estado: null as unknown as { progresso_modelos: Record<string, unknown> } }))
vi.mock('../../frontend/src/stores/fila', async () => {
  const { reactive } = await import('vue')
  fila_mock.estado = reactive({ progresso_modelos: {} as Record<string, unknown> })
  return { useFilaStore: () => fila_mock.estado }
})

import CardsVisual from '../../frontend/src/componentes/projeto/cards_visual.vue'

function visual(id: string, nome: string, faltando: { id: string; nome: string; tamanho_bytes: number }[] = []) {
  return {
    id, nome, descricao: `Descrição ${nome}`, checkpoint: 'x', lora: null, modo_video: 'ken_burns', modelo_movimento: null,
    faltando, tamanho_faltando: faltando.reduce((s, f) => s + f.tamanho_bytes, 0),
  }
}
const lista = () => [
  visual('desenho_2d', 'Desenho animado 2D'),
  visual('animacao_3d', 'Animação 3D'),
  { ...visual('realista', 'Realista', [{ id: 'realvisxl_v5', nome: 'RealVisXL', tamanho_bytes: 6979321856 }]), checkpoint: 'realvisxl_v5' },
  visual('livro_ilustrado', 'Livro ilustrado'),
]

async function montar_cards(modelValue: string | null) {
  api.listar_visuais.mockResolvedValue(lista())
  const w = montar(CardsVisual, { props: { modelValue } })
  await flushPromises()
  return w
}

describe('cards_visual', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.instalar_modelo.mockResolvedValue({ estado: 'baixando' })
    if (fila_mock.estado) fila_mock.estado.progresso_modelos = {}
  })

  it('mostra os quatro cards com nome e descrição', async () => {
    const w = await montar_cards('desenho_2d')
    for (const id of ['desenho_2d', 'animacao_3d', 'realista', 'livro_ilustrado']) {
      expect(w.find(`[data-testid="card-visual-${id}"]`).exists()).toBe(true)
    }
    expect(w.text()).toContain('Animação 3D')
    expect(w.text()).toContain('Descrição Realista')
  })

  it('destaca só o escolhido', async () => {
    const w = await montar_cards('animacao_3d')
    expect(w.find('[data-testid="card-visual-animacao_3d"]').attributes('aria-pressed')).toBe('true')
    expect(w.find('[data-testid="card-visual-desenho_2d"]').attributes('aria-pressed')).toBe('false')
  })

  it('personalizado não destaca nenhum e mostra o aviso', async () => {
    const w = await montar_cards('personalizado')
    expect(w.findAll('[aria-pressed="true"]')).toHaveLength(0)
    expect(w.text()).toContain('Visual personalizado (ajustado em Avançado)')
  })

  it('clicar emite o id', async () => {
    const w = await montar_cards(null)
    await w.find('[data-testid="card-visual-livro_ilustrado"]').trigger('click')
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['livro_ilustrado'])
  })

  it('Realista com modelo faltando mostra o tamanho e baixa pelo botão', async () => {
    const w = await montar_cards('desenho_2d')
    expect(w.text()).toContain('Precisa baixar 6,5 GB')
    const botao = w.findAll('button').find((b) => b.text().includes('Baixar agora'))!
    await botao.trigger('click')
    await flushPromises()
    expect(api.instalar_modelo).toHaveBeenCalledWith('realvisxl_v5')
    // O download segue em segundo plano: a lista só recarrega quando o SSE avisa o fim.
    expect(api.listar_visuais).toHaveBeenCalledTimes(1)
    w.unmount()
  })

  it('mostra o progresso do SSE e recarrega a lista ao concluir', async () => {
    const w = await montar_cards('realista')
    await w.find('[data-testid="card-visual-realista"]').findAll('button').find((b) => b.text().includes('Baixar agora'))!.trigger('click')
    await flushPromises()
    fila_mock.estado.progresso_modelos.realvisxl_v5 = { id: 'realvisxl_v5', fase: 'baixando', bytes: 3489660928, total: 6979321856 }
    await flushPromises()
    expect(w.find('[data-testid="card-visual-realista"]').text()).toContain('50%')
    expect(api.listar_visuais).toHaveBeenCalledTimes(1)
    fila_mock.estado.progresso_modelos.realvisxl_v5 = { id: 'realvisxl_v5', fase: 'concluido', bytes: 6979321856, total: 6979321856 }
    await flushPromises()
    expect(api.listar_visuais).toHaveBeenCalledTimes(2)
  })
})
