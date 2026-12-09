// episodio-editavel · 4.2 · card de edição de uma cena (campos, chips de estado e ações).
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { criar_vuetify } from '../../frontend/src/vuetify'
import { useFilaStore } from '../../frontend/src/stores/fila'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'
import CardCenaEdicao from '../../frontend/src/componentes/projeto/card_cena_edicao.vue'

const { traduzir_campo, gerar_midia_cena } = vi.hoisted(() => ({ traduzir_campo: vi.fn(), gerar_midia_cena: vi.fn() }))
vi.mock('../../frontend/src/api', async (original) => ({ ...(await original<object>()), traduzir_campo, gerar_midia_cena }))

const cena = {
  id: 'c1',
  projeto_id: 'p1',
  ordem: 2,
  descricao: 'Uma ponte',
  texto_fala: 'Olá, mundo',
  falante: 'narrador',
  duracao_s: 4,
  prompt_visual: 'a bridge at dawn',
  prompt_visual_pt: 'uma ponte ao amanhecer',
  prompt_movimento: 'slow pan',
  prompt_movimento_pt: 'giro lento',
  seed: '1',
  criado_em: 0,
  episodio: 1,
}
const estado_ok = { voz: 'pronta', imagem: 'pronta', video: 'pronta' }

function montar(extra: Record<string, unknown> = {}) {
  return mount(CardCenaEdicao, {
    props: { cena, falantes: ['narrador', 'Ana'], imagem_url: null, estado: estado_ok, ...extra } as never,
    global: { plugins: [criar_vuetify(), createPinia()] },
    attachTo: dom().body,
  })
}
// O tsconfig dos testes não inclui a lib DOM; o happy-dom fornece o document em runtime.
const dom = () => (globalThis as unknown as { document: { body: never; querySelector(s: string): { click(): void } } }).document
const clicar_no_corpo = (id: string) => dom().querySelector(`[data-testid="${id}"]`).click()
// Abre o painel "Avançado" (recolhido por padrão).
async function abrir_avancado(w: ReturnType<typeof montar>) {
  await w.find('[data-testid="avancado"] .v-expansion-panel-title').trigger('click')
  await new Promise((r) => setTimeout(r, 0))
  await w.vm.$nextTick()
}

const botao = (w: ReturnType<typeof montar>, id: string) => w.find(`[data-testid="${id}"]`)
async function digitar_fala(w: ReturnType<typeof montar>, valor: string) {
  await w.find('[data-testid="campo-fala"] textarea').setValue(valor)
}

describe('card_cena_edicao', () => {
  it('card recolhido: player, fala, falante e ações à vista; pares de prompt só em "Avançado"', async () => {
    const w = montar({ estado_render_cena: { ordem: 2, imagem: true, video: true }, previa: null })
    expect(w.find('[data-testid="campo-fala"]').exists()).toBe(true)
    expect(w.find('[data-testid="campo-falante"]').exists()).toBe(true)
    expect(botao(w, 'btn-gerar-cena').exists()).toBe(true)
    expect(botao(w, 'btn-pedir-ia').exists()).toBe(true)
    expect(w.find('[data-testid="cena-2-visual-pt"]').exists()).toBe(false)
    await abrir_avancado(w)
    expect(w.find('[data-testid="cena-2-visual-pt"]').exists()).toBe(true)
    w.unmount()
  })

  it('selo único: voz pronta + imagem desatualizada mostra só "Desatualizada"', () => {
    const w = montar({ estado: { ...estado_ok, imagem: 'desatualizada' } })
    const selos = w.findAll('[data-testid="estado-cena"]')
    expect(selos).toHaveLength(1)
    expect(selos[0].text()).toContain('Desatualizada')
    expect(w.find('[data-testid="estado-voz"]').exists()).toBe(false)
    w.unmount()
  })

  it('selo: erro com mensagem, gerando com progresso e falta gerar', () => {
    const w = montar({ estado: { ...estado_ok, video: 'pendente' }, erro: 'GPU sem memória' })
    expect(w.find('[data-testid="estado-cena"]').text()).toContain('GPU sem memória')
    w.unmount()
    const w2 = montar({ estado: { ...estado_ok, video: 'gerando' }, progresso: 40 })
    expect(w2.find('[data-testid="estado-cena"]').text()).toContain('Gerando')
    expect(w2.find('[data-testid="estado-cena"]').text()).toContain('40')
    w2.unmount()
    const w3 = montar({ estado: { ...estado_ok, video: 'pendente' } })
    expect(w3.find('[data-testid="estado-cena"]').text()).toContain('Falta gerar')
    w3.unmount()
  })

  it('"Gerar cena" gera o que falta, sem refazer, e aplica os jobs na fila', async () => {
    gerar_midia_cena.mockReset()
    gerar_midia_cena.mockResolvedValue({
      jobs: [{ id: 'jg', nome: 'x', gpu: null, prioridade: 'interativo', status: 'pendente', mensagem: null, sugestao: null, referencia: 'video:p1:cena:2' }],
    })
    const w = montar({ estado: { ...estado_ok, video: 'pendente' } })
    expect(botao(w, 'btn-gerar-cena').text()).toContain('Gerar cena')
    await botao(w, 'btn-gerar-cena').trigger('click')
    await new Promise((r) => setTimeout(r, 0))
    expect(gerar_midia_cena).toHaveBeenCalledWith('p1', 2, undefined)
    expect(useFilaStore().jobs.some((j) => j.id === 'jg')).toBe(true)
    w.unmount()
  })

  it('tudo em dia: "Gerar de novo" pede confirmação; confirmar refaz, cancelar não chama', async () => {
    gerar_midia_cena.mockReset()
    gerar_midia_cena.mockResolvedValue({ jobs: [] })
    const w = montar()
    expect(botao(w, 'btn-gerar-cena').text()).toContain('Gerar de novo')
    await botao(w, 'btn-gerar-cena').trigger('click')
    await w.vm.$nextTick()
    expect(gerar_midia_cena).not.toHaveBeenCalled()
    ;clicar_no_corpo('cancelar-refazer')
    await new Promise((r) => setTimeout(r, 0))
    expect(gerar_midia_cena).not.toHaveBeenCalled()
    await botao(w, 'btn-gerar-cena').trigger('click')
    await w.vm.$nextTick()
    ;clicar_no_corpo('confirmar-refazer')
    await new Promise((r) => setTimeout(r, 0))
    expect(gerar_midia_cena).toHaveBeenCalledWith('p1', 2, true)
    w.unmount()
  })

  it('"Gerar cena" fica desabilitado com edição não salva e mostra "Salve para gerar"', async () => {
    const w = montar({ estado: { ...estado_ok, video: 'pendente' } })
    await digitar_fala(w, 'mudou')
    expect(botao(w, 'btn-gerar-cena').attributes('disabled')).toBeDefined()
    expect(botao(w, 'btn-gerar-cena').text()).toContain('Salve para gerar')
    w.unmount()
  })

  it('duração: opções vão de duracao_min a duracao_max', async () => {
    const w = montar({ duracao_min: 3, duracao_max: 12 })
    await abrir_avancado(w)
    const itens = (w.findComponent('[data-testid="campo-duracao"]') as unknown as { props(n: string): number[] }).props('items')
    expect(itens).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    w.unmount()
  })

  it('cena sem fala gravada como texto vazio não conta como alterada', () => {
    const w = montar({ cena: { ...cena, texto_fala: '', falante: '', prompt_visual: '' }, estado: { ...estado_ok, voz: 'sem_fala' } })
    expect((w.vm as unknown as { tem_alteracoes: boolean }).tem_alteracoes).toBe(false)
    expect(botao(w, 'btn-salvar').attributes('disabled')).toBeDefined()
    expect(w.find('[data-testid="dica-salvar"]').exists()).toBe(false)
    w.unmount()
  })

  it('salvar emite só os campos mudados', async () => {
    const w = montar()
    expect(botao(w, 'btn-salvar').attributes('disabled')).toBeDefined()
    await digitar_fala(w, 'nova')
    await botao(w, 'btn-salvar').trigger('click')
    expect(w.emitted('salvar')![0][0]).toEqual({ texto_fala: 'nova' })
    w.unmount()
  })

  it('fala apagada vira null', async () => {
    const w = montar()
    await digitar_fala(w, '')
    await botao(w, 'btn-salvar').trigger('click')
    expect(w.emitted('salvar')![0][0]).toEqual({ texto_fala: null })
    w.unmount()
  })

  it('botões de gerar emitem o tipo', async () => {
    const w = montar({ estado: { voz: 'pendente', imagem: 'pronta', video: 'pendente' } })
    await abrir_avancado(w)
    await botao(w, 'btn-gerar-voz').trigger('click')
    await botao(w, 'btn-gerar-imagem').trigger('click')
    await botao(w, 'btn-gerar-video').trigger('click')
    expect(w.emitted('gerar')!.map((e) => e[0])).toEqual(['voz', 'imagem', 'video'])
    await botao(w, 'btn-pedir-ia').trigger('click')
    expect(w.emitted('pedir_ia')).toHaveLength(1)
    w.unmount()
  })

  it('"Gerar voz" fica desabilitado com alteração não salva e com sem_fala', async () => {
    const w = montar()
    await abrir_avancado(w)
    expect(botao(w, 'btn-gerar-voz').attributes('disabled')).toBeUndefined()
    await digitar_fala(w, 'outra')
    expect(botao(w, 'btn-gerar-voz').attributes('disabled')).toBeDefined()
    w.unmount()
    const w2 = montar({ estado: { ...estado_ok, voz: 'sem_fala' } })
    await abrir_avancado(w2)
    expect(botao(w2, 'btn-gerar-voz').attributes('disabled')).toBeDefined()
    w2.unmount()
  })

  it('"Gerar vídeo" fica desabilitado com a imagem pendente', async () => {
    const w = montar({ estado: { ...estado_ok, imagem: 'pendente' } })
    await abrir_avancado(w)
    expect(botao(w, 'btn-gerar-video').attributes('disabled')).toBeDefined()
    w.unmount()
  })

  it('re-sincroniza quando a cena da prop muda', async () => {
    const w = montar()
    await digitar_fala(w, 'rascunho')
    await w.setProps({ cena: { ...cena, texto_fala: 'da IA' } })
    expect((w.find('[data-testid="campo-fala"] textarea').element as { value: string }).value).toBe('da IA')
    expect(botao(w, 'btn-salvar').attributes('disabled')).toBeDefined()
    w.unmount()
  })

  it('mostra os pares "Imagem" e "Movimento" e salva os quatro campos alterados', async () => {
    const w = montar()
    await abrir_avancado(w)
    for (const base of ['cena-2-visual', 'cena-2-movimento']) {
      expect(w.find(`[data-testid="${base}-pt"]`).exists()).toBe(true)
      expect(w.find(`[data-testid="${base}-en"]`).exists()).toBe(true)
    }
    expect(w.text()).toContain('Imagem · Português')
    expect(w.text()).toContain('Movimento · Inglês')
    await w.find('[data-testid="cena-2-visual-pt"] textarea').setValue('pt v')
    await w.find('[data-testid="cena-2-visual-en"] textarea').setValue('en v')
    await w.find('[data-testid="cena-2-movimento-pt"] textarea').setValue('pt m')
    await w.find('[data-testid="cena-2-movimento-en"] textarea').setValue('en m')
    await botao(w, 'btn-salvar').trigger('click')
    expect(w.emitted('salvar')![0][0]).toEqual({
      prompt_visual_pt: 'pt v',
      prompt_visual: 'en v',
      prompt_movimento_pt: 'pt m',
      prompt_movimento: 'en m',
    })
    w.unmount()
  })

  it('"Traduzir →" fica desabilitado com edição não salva e, salvo, chama traduzir_campo', async () => {
    traduzir_campo.mockResolvedValue({ jobs: [{ id: 'j1', referencia: 'traducao:p1:cena:2:visual' }] })
    const w = montar()
    await abrir_avancado(w)
    const btn = () => botao(w, 'cena-2-visual-pt-en')
    expect(btn().attributes('disabled')).toBeUndefined()
    await w.find('[data-testid="cena-2-visual-pt"] textarea').setValue('editado')
    expect(btn().attributes('disabled')).toBeDefined()
    await w.find('[data-testid="cena-2-visual-pt"] textarea').setValue('uma ponte ao amanhecer')
    await btn().trigger('click')
    expect(traduzir_campo).toHaveBeenCalledWith('p1', { alvo: 'cena', chave: 2, campo: 'visual', direcao: 'pt_en' })
    w.unmount()
  })

  it('job de tradução ativo da cena marca o par como "traduzindo"', async () => {
    const w = montar()
    await abrir_avancado(w)
    useFilaStore().aplicar({
      id: 'j2', nome: 'traduzir_campo', gpu: null, prioridade: 'interativo', status: 'executando',
      mensagem: null, sugestao: null, referencia: 'traducao:p1:cena:2:movimento',
    })
    await w.vm.$nextTick()
    expect(w.find('[data-testid="cena-2-movimento-traduzindo"]').exists()).toBe(true)
    expect(w.find('[data-testid="cena-2-visual-traduzindo"]').exists()).toBe(false)
    w.unmount()
  })

  it('Rui sem voz: gerar cena, voz e vídeo desativados com o motivo; imagem ativa', async () => {
    const w = montar({ estado: { ...estado_ok, video: 'pendente' } })
    const store = useProjetoAtualStore()
    store.projeto = { id: 'p1', modo_voz: 'personagens' } as never
    store.personagens = [{ id: 'r', nome: 'Rui', voz: null }] as never
    await w.vm.$nextTick()
    expect(botao(w, 'btn-gerar-cena').attributes('disabled')).toBeDefined()
    await abrir_avancado(w)
    expect(botao(w, 'btn-gerar-voz').attributes('disabled')).toBeDefined()
    expect(botao(w, 'btn-gerar-video').attributes('disabled')).toBeDefined()
    expect(botao(w, 'btn-gerar-imagem').attributes('disabled')).toBeUndefined()
    expect(w.html()).toContain('title="Falta voz para: Rui"')
    w.unmount()
  })
})
