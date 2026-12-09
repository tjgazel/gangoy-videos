// movimento-real-comfyui · 2.4 · Pacote de pesos de movimento na seção Modelos da tela Sistema.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

const GB = 1024 ** 3
const api = vi.hoisted(() => ({
  listar_modelos: vi.fn(),
  instalar_modelo: vi.fn(),
  listar_pacotes_movimento: vi.fn(),
  instalar_pacote_movimento: vi.fn(),
  obter_resolucao_ltx: vi.fn(),
  definir_resolucao_ltx: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => ({ ...api }))

import PacoteMovimento from '../../frontend/src/componentes/pacote_movimento.vue'
import SecaoModelos from '../../frontend/src/componentes/secao_modelos.vue'
import { useFilaStore } from '../../frontend/src/stores/fila'

function pacote_ltx() {
  return {
    id: 'ltx',
    nome: 'LTX-Video',
    estado: 'ausente',
    tamanho_bytes: 11.5 * GB,
    faltam_bytes: 11.5 * GB,
    vram_min_gb: 6,
    arquivos: [
      { id: 'ltx_distilled_0_9_6', nome: 'LTX-Video 2B 0.9.6 distilled', tamanho_bytes: 6 * GB, estado: 'ausente' },
      { id: 'ltx_t5xxl_fp8', nome: 'T5-XXL fp8', tamanho_bytes: 5.5 * GB, estado: 'ausente' },
    ],
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  api.listar_modelos.mockResolvedValue([])
  api.listar_pacotes_movimento.mockResolvedValue([pacote_ltx()])
  api.instalar_pacote_movimento.mockResolvedValue({ id: 'ltx', estado: 'baixando' })
  api.obter_resolucao_ltx.mockResolvedValue({ resolucao_ltx: '960x544', opcoes: ['832x480', '960x544', '1216x704'] })
  api.definir_resolucao_ltx.mockImplementation(async (v: string) => ({ resolucao_ltx: v, opcoes: ['832x480', '960x544', '1216x704'] }))
})

describe('resolução do LTX no cartão (vozes-padrao · 4.12)', () => {
  it('a seção Modelos mostra a resolução do LTX dentro do cartão do LTX-Video', async () => {
    const wrapper = montar(SecaoModelos)
    await flushPromises()
    const cartao = wrapper.find('[data-testid="pacote-ltx"]')
    expect(cartao.exists()).toBe(true)
    expect(cartao.find('[data-testid="seletor-resolucao-ltx"]').exists()).toBe(true)
    expect(cartao.text()).toContain('960x544')
  })

  it('o cartão sem conteúdo extra não mostra a área extra', async () => {
    const wrapper = montar(PacoteMovimento, { props: { pacote_id: 'ltx' } })
    await flushPromises()
    expect(wrapper.find('[data-testid="pacote-extra"]').exists()).toBe(false)
  })
})

describe('pacote de movimento', () => {
  it('mostra nome, chip "ausente" e o botão com o tamanho que falta', async () => {
    const wrapper = montar(PacoteMovimento, { props: { pacote_id: 'ltx' } })
    await flushPromises()
    expect(wrapper.text()).toContain('LTX-Video')
    expect(wrapper.find('[data-testid="chip-status"]').text()).toContain('ausente')
    expect(wrapper.find('[data-testid="pacote-instalar"]').text()).toContain('Instalar pesos (11.5 GB)')
  })

  it('clique chama a API; a barra avança e o chip vira "instalado" com o evento "instalado"', async () => {
    const wrapper = montar(PacoteMovimento, { props: { pacote_id: 'ltx' } })
    await flushPromises()
    const fila = useFilaStore()
    await wrapper.find('[data-testid="pacote-instalar"]').trigger('click')
    await flushPromises()
    expect(api.instalar_pacote_movimento).toHaveBeenCalledWith('ltx')
    expect(wrapper.find('[data-testid="chip-status"]').text()).toContain('baixando')

    fila.progresso_modelos['ltx_distilled_0_9_6'] = { id: 'ltx_distilled_0_9_6', fase: 'baixando', bytes: 30, total: 100 }
    await flushPromises()
    expect(wrapper.find('[data-testid="pacote-percentual-ltx_distilled_0_9_6"]').text()).toBe('30%')
    fila.progresso_modelos['ltx_distilled_0_9_6'] = { id: 'ltx_distilled_0_9_6', fase: 'baixando', bytes: 60, total: 100 }
    await flushPromises()
    expect(wrapper.find('[data-testid="pacote-percentual-ltx_distilled_0_9_6"]').text()).toBe('60%')

    fila.progresso_modelos['ltx_distilled_0_9_6'] = { id: 'ltx_distilled_0_9_6', fase: 'concluido', bytes: 100, total: 100 }
    fila.progresso_modelos['ltx_t5xxl_fp8'] = { id: 'ltx_t5xxl_fp8', fase: 'concluido', bytes: 100, total: 100 }
    await flushPromises()
    expect(wrapper.find('[data-testid="chip-status"]').text()).toContain('instalado')
    expect(wrapper.find('[data-testid="pacote-instalar"]').exists()).toBe(false)
    expect(wrapper.emitted('instalado')).toHaveLength(1)
  })

  it('pacote parcial mostra só o que falta no botão', async () => {
    const p = pacote_ltx()
    p.estado = 'parcial'
    p.faltam_bytes = 5.5 * GB
    p.arquivos[0].estado = 'instalado'
    api.listar_pacotes_movimento.mockResolvedValue([p])
    const wrapper = montar(PacoteMovimento, { props: { pacote_id: 'ltx' } })
    await flushPromises()
    expect(wrapper.find('[data-testid="pacote-instalar"]').text()).toContain('5.5 GB')
  })

  it('erro de um arquivo mostra a mensagem e libera o botão', async () => {
    const wrapper = montar(PacoteMovimento, { props: { pacote_id: 'ltx' } })
    await flushPromises()
    await wrapper.find('[data-testid="pacote-instalar"]').trigger('click')
    await flushPromises()
    useFilaStore().progresso_modelos['ltx_t5xxl_fp8'] = { id: 'ltx_t5xxl_fp8', fase: 'erro', erro: 'Falha: rede caiu', sugestao: 'Tente de novo.' }
    await flushPromises()
    expect(wrapper.find('[data-testid="pacote-erro"]').text()).toContain('rede caiu')
    expect(wrapper.find('[data-testid="pacote-instalar"]').exists()).toBe(true)
  })

  it('a seção Modelos lista os pacotes e esconde do catálogo os arquivos de pacote', async () => {
    api.listar_modelos.mockResolvedValue([
      { id: 'sdxl', nome: 'SDXL', tipo: 'checkpoint', arquivo: 'a', tamanho_bytes: 10, url: 'u', estado: 'ausente' },
      { id: 'ltx_t5xxl_fp8', nome: 'T5-XXL fp8', tipo: 'text_encoder', pacote: 'ltx', arquivo: 'b', tamanho_bytes: 10, url: 'u', estado: 'ausente' },
    ])
    api.listar_pacotes_movimento.mockResolvedValue([pacote_ltx(), { ...pacote_ltx(), id: 'wan', nome: 'Wan 2.2 5B' }])
    const wrapper = montar(SecaoModelos)
    await flushPromises()
    expect(wrapper.find('[data-testid="modelo-sdxl"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="modelo-ltx_t5xxl_fp8"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="pacote-ltx"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="pacote-wan"]').exists()).toBe(true)
  })
})
