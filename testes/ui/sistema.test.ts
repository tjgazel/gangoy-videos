// estudio-shell-ui · tarefa 4 · Tela Sistema: recursos, fila e ferramentas, sem textos de dev.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { espioes, montar, sem_lixo } from './montar'

const perfil = {
  gpus: [
    {
      nome: 'RTX 4090',
      vram_total_gb: 24,
      vram_livre_gb: 20,
      classes: { llm: 'grande', imagem: 'alta', movimento: '4k' },
    },
  ],
  cpu: { nome: 'Ryzen 9', nucleos: 16 },
  ram: { total_gb: 64, livre_gb: 32 },
}

const api = vi.hoisted(() => ({
  obter_recursos: vi.fn(),
  obter_ferramentas: vi.fn(),
}))

vi.mock('../../frontend/src/api', () => {
  class ErroApi extends Error {}
  return {
    ErroApi,
    obter_status: vi.fn(async () => ({ nome: 'gangoy', versao: '0.0.0' })),
    obter_tema: vi.fn(async () => 'claro'),
    obter_recursos: api.obter_recursos,
    obter_ferramentas: api.obter_ferramentas,
    acao_ferramenta: vi.fn(),
    obter_workspace: vi.fn(async () => ({ pronto: true, caminho: 'C:\\ws', sugestao: 'C:\\ws' })),
    mover_workspace: vi.fn(),
    abrir_workspace: vi.fn(),
    obter_gpu_comfyui: vi.fn(async () => ({ gpus: [], gpu_comfyui: '0', gpu_comfyui_fixa: false })),
    definir_gpu_comfyui: vi.fn(async () => undefined),
    obter_gpu_voz: vi.fn(async () => ({ gpus: [], gpu_voz: 'auto', gpu_comfyui: '0' })),
    definir_gpu_voz: vi.fn(async () => undefined),
    obter_resolucao_ltx: vi.fn(async () => ({ resolucao_ltx: '960x544', opcoes: ['832x480', '960x544', '1216x704'] })),
    definir_resolucao_ltx: vi.fn(async (v: string) => ({ resolucao_ltx: v, opcoes: ['832x480', '960x544', '1216x704'] })),
    listar_vozes_locais: vi.fn(async () => []),
    obter_vozes_padrao: vi.fn(async () => ({ faltam: 0, aviso: null })),
    restaurar_vozes_padrao: vi.fn(async () => []),
    excluir_voz_local: vi.fn(async () => undefined),
    listar_modelos_ollama: vi.fn(async () => []),
  }
})

// A fila tem o próprio teste; aqui basta um store com as listas que a tela lê.
vi.mock('../../frontend/src/stores/fila', () => ({
  useFilaStore: () => ({
    jobs: [],
    pendentes: [{}, {}],
    ativos: [{}],
    concluidos: [],
    com_erro: [],
    carregar: async () => {},
    conectar: () => {},
  }),
}))

import Sistema from '../../frontend/src/telas/sistema.vue'

interface ElementoDom { click(): void }
const doc = (globalThis as unknown as {
  document: { body: unknown; querySelector<T = unknown>(s: string): T | null }
}).document

function ferramenta(nome: string, estado: string) {
  return { nome, rotulo: nome, estado, mensagem: '', versao: null, torch_cuda: null }
}
import { roteador } from '../../frontend/src/router'

beforeEach(() => {
  api.obter_recursos.mockReset()
  api.obter_ferramentas.mockReset()
  api.obter_ferramentas.mockResolvedValue({ ferramentas: [] })
})

describe('sistema', () => {
  it('sistema mostra recursos sem textos de dev', async () => {
    api.obter_recursos.mockResolvedValue(perfil)
    const wrapper = montar(Sistema)
    await flushPromises()

    const html = wrapper.html()
    expect(html).toContain('RTX 4090')
    expect(html).toContain('Ryzen 9')
    expect(html).toContain('64 GB')
    expect(html).not.toContain('critério C-1')
    expect(html).not.toContain('npm run dev')
    expect(wrapper.find('[data-testid="tabela-gpus"] table').exists()).toBe(true)
    // A pasta de trabalho mudou para a página Configurações (configuracao-provedores, D6).
    expect(wrapper.find('[data-testid="secao-workspace"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="chip-status"]').length).toBeGreaterThan(0)
    expect(sem_lixo(wrapper)).toEqual([])
    expect(espioes.aviso).not.toHaveBeenCalled()
    expect(espioes.erro).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('sistema mostra erro com "Tentar de novo" quando os recursos falham', async () => {
    api.obter_recursos.mockRejectedValueOnce(new Error('fora do ar'))
    const wrapper = montar(Sistema)
    await flushPromises()

    expect(wrapper.find('[data-testid="estado-tela"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Abra o app pelo atalho ou reinicie-o')

    api.obter_recursos.mockResolvedValue(perfil)
    await wrapper.find('[data-testid="estado-tela"] button').trigger('click')
    await flushPromises()

    expect(api.obter_recursos).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="estado-tela"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('RTX 4090')
    wrapper.unmount()
  })

  // vozes-padrao · 4.11 · GPU no cartão da ferramenta e vozes pelo cartão do VoxCPM2.
  it('GPU da voz e do ComfyUI ficam dentro dos cartões, sem seções soltas', async () => {
    api.obter_recursos.mockResolvedValue(perfil)
    api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta('voxcpm', 'ok'), ferramenta('comfyui', 'ok')] })
    const wrapper = montar(Sistema)
    await flushPromises()

    expect(wrapper.findAll('[data-testid="seletor-gpu-voz"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="seletor-gpu-comfyui"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="ferramenta-voxcpm"] [data-testid="seletor-gpu-voz"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="ferramenta-comfyui"] [data-testid="seletor-gpu-comfyui"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('VoxCPM2 pronto mostra "Criar voz" e "Gerenciar vozes"; ausente, não', async () => {
    api.obter_recursos.mockResolvedValue(perfil)
    api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta('voxcpm', 'ok')] })
    const wrapper = montar(Sistema, { attachTo: doc.body } as never)
    await flushPromises()

    const cartao = wrapper.get('[data-testid="ferramenta-voxcpm"]')
    expect(cartao.find('[data-testid="btn-criar-voz-sistema"]').exists()).toBe(true)
    expect(cartao.find('[data-testid="btn-gerenciar-vozes"]').exists()).toBe(true)

    await cartao.get('[data-testid="btn-criar-voz-sistema"]').trigger('click')
    await flushPromises()
    expect(doc.querySelector('[data-testid="modal-criar-voz"]')).not.toBeNull()
    doc.querySelector<ElementoDom>('[data-testid="btn-fechar-criar-voz"]')!.click()
    await flushPromises()
    expect(doc.querySelector('[data-testid="modal-criar-voz"]')).toBeNull()

    await cartao.get('[data-testid="btn-gerenciar-vozes"]').trigger('click')
    await flushPromises()
    expect(doc.querySelector('[data-testid="modal-gerenciar-vozes"]')).not.toBeNull()
    wrapper.unmount()

    api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta('voxcpm', 'ausente')] })
    const w2 = montar(Sistema)
    await flushPromises()
    expect(w2.find('[data-testid="btn-criar-voz-sistema"]').exists()).toBe(false)
    expect(w2.find('[data-testid="btn-gerenciar-vozes"]').exists()).toBe(false)
    w2.unmount()
  })

  it('rotas antigas removidas', async () => {
    api.obter_recursos.mockResolvedValue(perfil)
    const caminhos = roteador.getRoutes().map((r) => r.path)
    expect(caminhos).not.toContain('/pipeline')
    expect(caminhos).not.toContain('/ferramentas')
    expect(caminhos).toContain('/sistema')

    const wrapper = montar(Sistema)
    await flushPromises()
    expect(wrapper.find('[data-testid="tela-ferramentas"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
