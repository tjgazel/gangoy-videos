// selecao_imagem: Estilo e Checkpoint com o texto do item escolhido logo abaixo, que muda na hora.
import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import SelecaoImagem from '../../frontend/src/componentes/projeto/selecao_imagem.vue'

const catalogo = [
  { id: 'sdxl', nome: 'SDXL Base', tipo: 'checkpoint', arquivo: 'sdxl.safetensors', descricao: 'Modelo geral, versátil.', gatilho: '', estado: 'instalado' },
  { id: 'realvis', nome: 'RealVisXL', tipo: 'checkpoint', arquivo: 'realvis.safetensors', descricao: 'Fotorrealismo.', gatilho: '', estado: 'instalado' },
  { id: 'anime', nome: 'Anime', tipo: 'lora', arquivo: 'anime.safetensors', descricao: 'Traço de anime.', licenca: 'MIT', gatilho: 'anime_style', estado: 'instalado' },
]
function montar_sel(props: object = {}) {
  return montar(SelecaoImagem, {
    props: { estilo: null, checkpoint: 'sdxl.safetensors', loras: ['anime.safetensors', 'meu_estilo.safetensors'], catalogo, ...props },
  })
}
const texto = (w: ReturnType<typeof montar>, id: string) => w.get(`[data-testid="${id}"]`).text()

describe('selecao_imagem', () => {
  it('Descrição muda com a escolha', async () => {
    const w = montar_sel()
    expect(texto(w, 'select-checkpoint')).toContain('Modelo geral, versátil.')
    await w.setProps({ checkpoint: 'realvis.safetensors' })
    expect(texto(w, 'select-checkpoint')).toContain('Fotorrealismo.')
    expect(texto(w, 'select-checkpoint')).not.toContain('Modelo geral')
    w.unmount()
  })

  it('emite update:checkpoint ao trocar', async () => {
    const w = montar_sel()
    w.findAllComponents({ name: 'VSelect' }).find((c) => c.attributes('data-testid') === 'select-checkpoint')!.vm.$emit('update:modelValue', 'realvis.safetensors')
    await flushPromises()
    expect(w.emitted('update:checkpoint')![0]).toEqual(['realvis.safetensors'])
    w.unmount()
  })

  it('Sem estilo', () => {
    const w = montar_sel()
    expect(texto(w, 'select-estilo')).toContain('Sem estilo: a imagem usa só o checkpoint.')
    w.unmount()
  })

  it('LoRA do usuário', () => {
    const w = montar_sel({ estilo: 'meu_estilo.safetensors' })
    expect(texto(w, 'select-estilo')).toContain('LoRA adicionada por você, sem descrição.')
    w.unmount()
  })

  it('LoRA do catálogo mostra descrição, licença e gatilho', () => {
    const w = montar_sel({ estilo: 'anime.safetensors' })
    expect(texto(w, 'select-estilo')).toContain('Traço de anime.')
    expect(texto(w, 'select-estilo')).toContain('Licença: MIT · Palavra-gatilho: anime_style')
    w.unmount()
  })

  it('estilo do catálogo aparece pelo nome; LoRA do usuário, pelo arquivo', () => {
    const w = montar_sel({ estilo: 'anime.safetensors' })
    const sel = w.findAllComponents({ name: 'VSelect' }).find((c) => c.attributes('data-testid') === 'select-estilo')!
    const itens = sel.props('items') as Array<{ title: string; value: string | null }>
    expect(itens.find((i) => i.value === 'anime.safetensors')?.title).toBe('Anime')
    expect(itens.find((i) => i.value === 'meu_estilo.safetensors')?.title).toBe('meu_estilo.safetensors')
    w.unmount()
  })

  it('sem checkpoint instalado mostra o aviso com o link', () => {
    const w = montar_sel({ catalogo: [], checkpoint: null })
    expect(w.find('[data-testid="aviso-sem-checkpoint"]').exists()).toBe(true)
    expect(w.find('[data-testid="link-modelos"]').exists()).toBe(true)
    w.unmount()
  })
})
