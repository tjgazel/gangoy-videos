// episodio-editavel 4.4 · diálogo "Pedir à IA" numa cena (fala ou imagem), com sugestão e ficha opcional.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { criar_vuetify } from '../../frontend/src/vuetify'
import { corpo_documento, type ElementoMin } from './montar'

type El = ElementoMin & { hasAttribute(n: string): boolean; checked?: boolean }
const corpo_dom = (globalThis as unknown as { document: { body: never } }).document.body

const api = vi.hoisted(() => ({
  reescrever_cena: vi.fn(),
  obter_sugestao: vi.fn(),
  descartar_sugestao: vi.fn(),
  editar_cena: vi.fn(),
  renderizar_cena: vi.fn(),
  atualizar_personagem: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => api)

import DialogoPedirIa from '../../frontend/src/componentes/projeto/dialogo_pedir_ia.vue'
import { useFilaStore } from '../../frontend/src/stores/fila'

const cena = { ordem: 2, episodio: 1, texto_fala: 'Fala antiga', falante: 'Lia', prompt_visual: 'visual antigo', prompt_visual_pt: 'visual antigo em português', descricao: 'd', duracao_s: 4, seed: 1 }
const sugestao_imagem = {
  alvo: 'imagem', criado_em: 'x', prompt_visual: 'Lia de capa vermelha', antes: 'visual antigo',
  ficha: { personagem_id: 'lia', nome: 'Lia', descricao_visual: 'capa vermelha', antes: 'capa azul' },
}

function job(status: string, extra: object = {}) {
  return {
    id: 'j1', nome: 'reescrever_cena', gpu: null, prioridade: 'interativo', status, mensagem: null, sugestao: null,
    referencia: 'cena:p1:cena_2:imagem', progresso: 0, etapa: null, cancelado_em: null, criado_em: 1, ...extra,
  }
}

function montar() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const fila = useFilaStore()
  const wrapper = mount(DialogoPedirIa, {
    props: { projeto_id: 'p1', ordem: 2, cena: cena as never },
    global: { plugins: [criar_vuetify(), pinia] },
    attachTo: corpo_dom,
  })
  return { wrapper, fila }
}

const q = (seletor: string) => corpo_documento().querySelector(seletor) as El | null
async function digitar(texto: string) {
  const campo = q('[data-testid="campo-instrucao"] textarea') as unknown as { value: string; dispatchEvent(e: unknown): void }
  campo.value = texto
  campo.dispatchEvent(new (globalThis as unknown as { Event: new (t: string) => unknown }).Event('input'))
  await flushPromises()
}
async function pedir_e_concluir(fila: ReturnType<typeof useFilaStore>, alvo: 'fala' | 'imagem', sugestao: unknown) {
  api.reescrever_cena.mockResolvedValue({ jobs: [{ id: 'j1', referencia: `cena:p1:cena_2:${alvo}` }] })
  await digitar('mudar')
  q('[data-testid="btn-pedir"]')!.click()
  await flushPromises()
  api.obter_sugestao.mockResolvedValue(sugestao)
  fila.jobs = [job('concluido', { referencia: `cena:p1:cena_2:${alvo}` }) as never]
  await flushPromises()
}

describe('dialogo_pedir_ia', () => {
  beforeEach(() => {
    Object.values(api).forEach((f) => f.mockReset())
    api.obter_sugestao.mockResolvedValue(null)
    api.editar_cena.mockResolvedValue({})
    api.renderizar_cena.mockResolvedValue({ jobs: [] })
    api.atualizar_personagem.mockResolvedValue({})
    api.descartar_sugestao.mockResolvedValue(undefined)
  })

  it('Pedir manda a instrução para reescrever_cena e mostra o progresso', async () => {
    const { wrapper, fila } = montar()
    await flushPromises()
    expect(q('[data-testid="btn-pedir"]')!.hasAttribute('disabled')).toBe(true)
    api.reescrever_cena.mockResolvedValue({ jobs: [{ id: 'j1', referencia: 'cena:p1:cena_2:fala' }] })
    await digitar('mais curta')
    q('[data-testid="btn-pedir"]')!.click()
    await flushPromises()
    expect(api.reescrever_cena).toHaveBeenCalledWith('p1', 2, 'fala', 'mais curta')
    fila.jobs = [job('executando', { referencia: 'cena:p1:cena_2:fala' }) as never]
    await flushPromises()
    expect(corpo_documento().textContent).toContain('A IA está reescrevendo')
    wrapper.unmount()
  })

  it('aceitar a imagem sem a ficha: edita o prompt, renderiza e não toca no personagem', async () => {
    const { wrapper, fila } = montar()
    await flushPromises()
    q('[data-testid="alvo-imagem"]')!.click()
    await flushPromises()
    await pedir_e_concluir(fila, 'imagem', sugestao_imagem)
    expect(corpo_documento().textContent).toContain('capa vermelha')
    expect(q('[data-testid="caixa-ficha"] input')!.checked).toBe(false)
    q('[data-testid="btn-usar"]')!.click()
    await flushPromises()
    expect(api.editar_cena).toHaveBeenCalledWith('p1', 2, { prompt_visual: 'Lia de capa vermelha' })
    expect(api.renderizar_cena).toHaveBeenCalledWith('p1', 2)
    expect(api.atualizar_personagem).not.toHaveBeenCalled()
    expect(api.descartar_sugestao).toHaveBeenCalledWith('p1', 2, 'imagem')
    expect(wrapper.emitted('aplicado')).toHaveLength(1)
    expect(wrapper.emitted('fechar')).toHaveLength(1)
    wrapper.unmount()
  })

  it('com a caixa marcada atualiza a ficha antes de renderizar', async () => {
    const { wrapper, fila } = montar()
    await flushPromises()
    q('[data-testid="alvo-imagem"]')!.click()
    await flushPromises()
    await pedir_e_concluir(fila, 'imagem', sugestao_imagem)
    q('[data-testid="caixa-ficha"] input')!.click()
    await flushPromises()
    q('[data-testid="btn-usar"]')!.click()
    await flushPromises()
    expect(api.atualizar_personagem).toHaveBeenCalledWith('lia', { descricao_visual: 'capa vermelha' })
    expect(api.atualizar_personagem.mock.invocationCallOrder[0]).toBeLessThan(api.renderizar_cena.mock.invocationCallOrder[0])
    wrapper.unmount()
  })

  it('sugestão com os dois lados: cena recebe prompt_visual e prompt_visual_pt; personagem, descricao_visual e descricao_visual_en', async () => {
    const { wrapper, fila } = montar()
    await flushPromises()
    q('[data-testid="alvo-imagem"]')!.click()
    await flushPromises()
    await pedir_e_concluir(fila, 'imagem', {
      ...sugestao_imagem, prompt_visual_pt: 'Lia de capa vermelha (pt)',
      ficha: { ...sugestao_imagem.ficha, descricao_visual_en: 'red cape' },
    })
    // Imagem: antes e depois em português e em inglês, como nos cards.
    expect(q('[data-testid="texto-antes-pt"]')!.textContent).toContain('visual antigo em português')
    expect(q('[data-testid="texto-antes"]')!.textContent).toContain('visual antigo')
    expect(q('[data-testid="texto-depois-pt"]')!.textContent).toContain('Lia de capa vermelha (pt)')
    expect(q('[data-testid="texto-depois"]')!.textContent).toContain('Lia de capa vermelha')
    q('[data-testid="caixa-ficha"] input')!.click()
    await flushPromises()
    q('[data-testid="btn-usar"]')!.click()
    await flushPromises()
    expect(api.editar_cena).toHaveBeenCalledWith('p1', 2, { prompt_visual: 'Lia de capa vermelha', prompt_visual_pt: 'Lia de capa vermelha (pt)' })
    expect(api.atualizar_personagem).toHaveBeenCalledWith('lia', { descricao_visual: 'capa vermelha', descricao_visual_en: 'red cape' })
    wrapper.unmount()
  })

  it('fala aceita: edita o texto e não renderiza', async () => {
    const { wrapper, fila } = montar()
    await flushPromises()
    await pedir_e_concluir(fila, 'fala', { alvo: 'fala', criado_em: 'x', texto_fala: 'Fala nova', antes: 'Fala antiga' })
    expect(corpo_documento().textContent).toContain('Fala nova')
    q('[data-testid="btn-usar"]')!.click()
    await flushPromises()
    expect(api.editar_cena).toHaveBeenCalledWith('p1', 2, { texto_fala: 'Fala nova' })
    expect(api.renderizar_cena).not.toHaveBeenCalled()
    expect(wrapper.emitted('aplicado')).toHaveLength(1)
    wrapper.unmount()
  })

  it('já existe sugestão guardada: mostra direto e Descartar volta ao passo 1', async () => {
    api.obter_sugestao.mockResolvedValue({ alvo: 'fala', criado_em: 'x', texto_fala: 'Guardada', antes: 'Fala antiga' })
    const { wrapper } = montar()
    await flushPromises()
    expect(corpo_documento().textContent).toContain('Guardada')
    q('[data-testid="btn-descartar"]')!.click()
    await flushPromises()
    expect(api.descartar_sugestao).toHaveBeenCalledWith('p1', 2, 'fala')
    expect(q('[data-testid="btn-pedir"]')).not.toBeNull()
    wrapper.unmount()
  })

  it('job com erro mostra a mensagem e a sugestão', async () => {
    const { wrapper, fila } = montar()
    await flushPromises()
    api.reescrever_cena.mockResolvedValue({ jobs: [{ id: 'j1', referencia: 'cena:p1:cena_2:fala' }] })
    await digitar('x')
    q('[data-testid="btn-pedir"]')!.click()
    await flushPromises()
    fila.jobs = [job('erro', { mensagem: 'Ollama fora', sugestao: 'Abra o Ollama.', referencia: 'cena:p1:cena_2:fala' }) as never]
    await flushPromises()
    expect(corpo_documento().textContent).toContain('Ollama fora')
    expect(corpo_documento().textContent).toContain('Abra o Ollama.')
    wrapper.unmount()
  })
})
