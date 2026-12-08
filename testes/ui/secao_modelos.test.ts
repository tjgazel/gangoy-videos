// imagem-real-por-cena · 1.5 · Seção Modelos: instalar pela tela, barra de progresso e erro.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

const api = vi.hoisted(() => ({
  listar_modelos: vi.fn(),
  instalar_modelo: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => ({ ...api }))

import SecaoModelos from '../../frontend/src/componentes/secao_modelos.vue'
import { useFilaStore } from '../../frontend/src/stores/fila'

const sdxl = {
  id: 'sdxl_base_1_0',
  nome: 'Stable Diffusion XL Base 1.0',
  tipo: 'checkpoint',
  arquivo: 'sd_xl_base_1.0.safetensors',
  tamanho_bytes: 6938078334,
  url: 'https://exemplo.test/sdxl.safetensors',
  estado: 'ausente',
}

beforeEach(() => {
  vi.clearAllMocks()
  api.listar_modelos.mockResolvedValue([{ ...sdxl }])
  api.instalar_modelo.mockResolvedValue({ id: sdxl.id, estado: 'baixando' })
})

describe('seção Modelos', () => {
  it('lista o catálogo com chip "ausente", tamanho e botão Instalar', async () => {
    const wrapper = montar(SecaoModelos)
    await flushPromises()
    expect(wrapper.text()).toContain('Stable Diffusion XL Base 1.0')
    expect(wrapper.text()).toContain('6.5 GB')
    expect(wrapper.find('[data-testid="chip-status"]').text()).toContain('ausente')
    expect(wrapper.find('[data-testid="modelo-instalar"]').exists()).toBe(true)
  })

  it('clique em Instalar chama a API; a barra mostra 45% e o concluido vira "instalado"', async () => {
    const wrapper = montar(SecaoModelos)
    await flushPromises()
    const fila = useFilaStore()
    await wrapper.find('[data-testid="modelo-instalar"]').trigger('click')
    await flushPromises()
    expect(api.instalar_modelo).toHaveBeenCalledWith(sdxl.id)

    fila.progresso_modelos[sdxl.id] = { id: sdxl.id, fase: 'baixando', bytes: 45, total: 100 }
    await flushPromises()
    expect(wrapper.find('[data-testid="modelo-percentual"]').text()).toBe('45%')

    fila.progresso_modelos[sdxl.id] = { id: sdxl.id, fase: 'concluido', bytes: 100, total: 100 }
    await flushPromises()
    expect(wrapper.find('[data-testid="chip-status"]').text()).toContain('instalado')
    expect(wrapper.find('[data-testid="modelo-instalar"]').exists()).toBe(false)
  })

  it('no erro mostra a mensagem e a sugestão', async () => {
    const wrapper = montar(SecaoModelos)
    await flushPromises()
    useFilaStore().progresso_modelos[sdxl.id] = {
      id: sdxl.id,
      fase: 'erro',
      erro: 'Falha ao instalar o modelo: rede caiu',
      sugestao: 'Verifique a rede e tente de novo.',
    }
    await flushPromises()
    const alerta = wrapper.find('[data-testid="modelo-erro"]')
    expect(alerta.text()).toContain('rede caiu')
    expect(alerta.text()).toContain('Verifique a rede')
    expect(wrapper.find('[data-testid="modelo-instalar"]').exists()).toBe(true)
  })

  it('Grupos e descrição', async () => {
    api.listar_modelos.mockResolvedValue([
      { ...sdxl, descricao: 'Base de imagem.', licenca: 'openrail++' },
      { id: 'lora_a', nome: 'Estilo A', tipo: 'lora', arquivo: 'a.safetensors', tamanho_bytes: 1048576, url: 'https://x.test/a', descricao: 'Traço de aquarela.', licenca: 'apache-2.0', gatilho: 'aquarela_xyz', estado: 'ausente' },
      { id: 'ltx_x', nome: 'LTX peso', tipo: 'diffusion_model', pacote: 'ltx', arquivo: 'l.safetensors', tamanho_bytes: 1048576, url: 'https://x.test/l', descricao: 'Peso de vídeo.', gatilho: null, estado: 'ausente' },
    ])
    const wrapper = montar(SecaoModelos)
    await flushPromises()
    const grupo = (g: string) => wrapper.find(`[data-testid="grupo-${g}"]`)
    expect(grupo('imagem').text()).toContain('Checkpoints de imagem')
    expect(grupo('imagem').text()).toContain('Stable Diffusion XL Base 1.0')
    expect(grupo('imagem').text()).toContain('Base de imagem.')
    expect(grupo('imagem').text()).toContain('Licença: openrail++')
    expect(grupo('estilos').text()).toContain('Estilos')
    expect(grupo('estilos').text()).toContain('Estilo A')
    expect(grupo('estilos').text()).toContain('Licença: apache-2.0')
    expect(grupo('estilos').text()).toContain('Palavra-gatilho: aquarela_xyz')
    // Os arquivos de pacote de vídeo ficam na seção "Pesos de movimento", não nos grupos do catálogo.
    expect(grupo('video').exists()).toBe(false)
    expect(grupo('imagem').text()).not.toContain('LTX peso')
  })
})

// organizar-modelos-sistema · Os itens ficam agrupados sob o ComfyUI, com o papel de cada grupo.
describe('seção Modelos agrupada sob o ComfyUI', () => {
  it('mostra o título do ComfyUI e explica checkpoint, estilo e pesos de movimento', async () => {
    api.listar_modelos.mockResolvedValue([
      { ...sdxl },
      { id: 'lora_a', nome: 'Estilo A', tipo: 'lora', arquivo: 'a.safetensors', tamanho_bytes: 1048576, url: 'https://x.test/a', gatilho: 'aquarela_xyz', estado: 'instalado' },
    ])
    const wrapper = montar(SecaoModelos)
    await flushPromises()
    const secao = wrapper.find('[data-testid="secao-modelos"]')
    expect(secao.find('h2').text()).toBe('ComfyUI: modelos e estilos')
    const explicacao = (g: string) => wrapper.find(`[data-testid="explicacao-${g}"]`).text()
    expect(explicacao('imagem')).toContain('visual base')
    expect(explicacao('estilos')).toContain('por cima do checkpoint')
    expect(explicacao('movimento')).toContain('vídeo')
    // As ações continuam: Instalar no ausente, chip "instalado" no estilo e a palavra-gatilho.
    expect(wrapper.find('[data-testid="grupo-imagem"] [data-testid="modelo-instalar"]').exists()).toBe(true)
    const estilos = wrapper.find('[data-testid="grupo-estilos"]')
    expect(estilos.find('[data-testid="chip-status"]').text()).toContain('instalado')
    expect(estilos.text()).toContain('Palavra-gatilho: aquarela_xyz')
  })
})
