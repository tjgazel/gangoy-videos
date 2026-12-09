// vozes-padrao · 4.11 · Modal "Gerenciar vozes" da tela Sistema (spec telas-projeto "Vozes na tela
// Sistema" — Gerenciar vozes): todas as vozes, padrão primeiro, com gênero e faixa, ouvir, excluir com
// confirmação (voz em uso mostra o erro) e "Restaurar vozes padrão" só quando falta alguma.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

interface ElementoDom {
  click(): void; textContent: string | null; hasAttribute(nome: string): boolean
  value?: string; dispatchEvent(e: unknown): boolean
}
const doc = (globalThis as unknown as {
  document: { body: unknown; querySelector(s: string): ElementoDom | null; querySelectorAll(s: string): ArrayLike<ElementoDom> }
}).document
const G = globalThis as unknown as {
  Event: new (tipo: string, o?: object) => unknown
  KeyboardEvent: new (tipo: string, o?: object) => unknown
}

const api = vi.hoisted(() => ({
  listar_vozes_locais: vi.fn(),
  excluir_voz_local: vi.fn(),
  obter_vozes_padrao: vi.fn(),
  restaurar_vozes_padrao: vi.fn(),
  renomear_voz_local: vi.fn(),
}))
vi.mock('../../frontend/src/api', async (original) => ({ ...(await original<object>()), ...api }))

const tocar_previa = vi.hoisted(() => vi.fn())
vi.mock('../../frontend/src/componentes/voz/previa_voz', () => ({ tocar_previa }))

import GerenciarVozes from '../../frontend/src/componentes/voz/gerenciar_vozes.vue'

function voz(id: string, nome: string, extra: Record<string, unknown> = {}) {
  return {
    id, voz_id: `voxcpm/${id}`, nome, tipo: 'desenhada', descricao: null, semente: null,
    arquivo_referencia: null, transcricao_referencia: null, genero: 'feminino', faixa_etaria: 'adulto',
    autorizacao_em: null, criada_em: 1, padrao: false, ...extra,
  }
}

const VOZES = [
  voz('abc', 'Minha voz', { tipo: 'clonada', genero: 'masculino', faixa_etaria: 'idoso' }),
  voz('padrao-adulto_f1', 'Ana', { padrao: true }),
]

beforeEach(() => {
  vi.clearAllMocks()
  api.listar_vozes_locais.mockResolvedValue(VOZES)
  api.excluir_voz_local.mockResolvedValue(undefined)
  api.obter_vozes_padrao.mockResolvedValue({ faltam: 0, aviso: null })
  api.restaurar_vozes_padrao.mockResolvedValue([])
  api.renomear_voz_local.mockResolvedValue(VOZES[0])
  tocar_previa.mockResolvedValue(undefined)
})

const linhas = () => Array.from(doc.querySelectorAll('[data-testid="linha-voz"]'))

async function abrir() {
  const w = montar(GerenciarVozes, { attachTo: doc.body } as never)
  await flushPromises()
  return w
}

describe('gerenciar_vozes', () => {
  it('lista todas as vozes, padrão primeiro, com etiqueta e faixa', async () => {
    const w = await abrir()
    const l = linhas()
    expect(l).toHaveLength(2)
    expect(l[0]!.textContent).toContain('Ana')
    expect(l[0]!.textContent).toContain('Padrão')
    expect(l[0]!.textContent).toContain('Adulto')
    expect(l[1]!.textContent).toContain('Minha voz')
    expect(l[1]!.textContent).toContain('Clonada')
    expect(l[1]!.textContent).toContain('Idoso')
    expect(l[1]!.textContent).toContain('Masculina')
    w.unmount()
  })

  it('ouvir toca a prévia da voz', async () => {
    const w = await abrir()
    ;(doc.querySelectorAll('[data-testid="ouvir-voz-gerenciar"]')[1] as ElementoDom).click()
    await flushPromises()
    expect(tocar_previa).toHaveBeenCalledWith('voxcpm/abc')
    w.unmount()
  })

  it('excluir pede confirmação, chama a API e recarrega a lista', async () => {
    const w = await abrir()
    ;(doc.querySelectorAll('[data-testid="excluir-voz-gerenciar"]')[1] as ElementoDom).click()
    await flushPromises()
    expect(doc.querySelector('[data-testid="confirmar-exclusao"]')?.textContent).toContain('Minha voz')
    expect(api.excluir_voz_local).not.toHaveBeenCalled()
    api.listar_vozes_locais.mockResolvedValue([VOZES[1]])
    doc.querySelector('[data-testid="confirmar-exclusao-sim"]')!.click()
    await flushPromises()
    expect(api.excluir_voz_local).toHaveBeenCalledWith('abc')
    expect(api.listar_vozes_locais).toHaveBeenCalledTimes(2)
    expect(linhas()).toHaveLength(1)
    expect(w.emitted('vozes-alteradas')).toHaveLength(1)
    w.unmount()
  })

  it('voz em uso: mostra o erro do backend e mantém a voz', async () => {
    api.excluir_voz_local.mockRejectedValue(new Error('A voz "Ana" está em uso: narrador do projeto "Lendas".'))
    const w = await abrir()
    ;(doc.querySelectorAll('[data-testid="excluir-voz-gerenciar"]')[0] as ElementoDom).click()
    await flushPromises()
    doc.querySelector('[data-testid="confirmar-exclusao-sim"]')!.click()
    await flushPromises()
    expect(doc.querySelector('[data-testid="erro-gerenciar-vozes"]')?.textContent).toContain('em uso: narrador do projeto "Lendas"')
    expect(linhas()).toHaveLength(2)
    w.unmount()
  })

  it('"Restaurar vozes padrão" fica sempre visível, desativado quando não falta nenhuma, e recarrega a lista', async () => {
    const w = await abrir()
    const inativo = doc.querySelector('[data-testid="btn-restaurar-vozes-padrao"]')
    expect(inativo).not.toBeNull()
    expect(inativo!.hasAttribute('disabled')).toBe(true)
    expect(doc.querySelector('[data-testid="padrao-completas"]')?.textContent).toContain('Todas as vozes padrão estão instaladas')
    w.unmount()

    api.obter_vozes_padrao.mockResolvedValue({ faltam: 2, aviso: null })
    const w2 = await abrir()
    const btn = doc.querySelector('[data-testid="btn-restaurar-vozes-padrao"]')
    expect(btn).not.toBeNull()
    api.obter_vozes_padrao.mockResolvedValue({ faltam: 0, aviso: null })
    btn!.click()
    await flushPromises()
    expect(api.restaurar_vozes_padrao).toHaveBeenCalledTimes(1)
    expect(api.listar_vozes_locais).toHaveBeenCalledTimes(3)
    expect(doc.querySelector('[data-testid="btn-restaurar-vozes-padrao"]')!.hasAttribute('disabled')).toBe(true)
    w2.unmount()
  })

  // renomear-voz · 2.1 · Renomear no próprio painel: lápis abre o campo inline; Enter/Salvar grava,
  // Esc/Cancelar fecha sem chamar a API; erro (409) aparece e o campo continua aberto.
  const campo = () => doc.querySelector('[data-testid="campo-renomear-voz"] input')
  function digitar(texto: string) {
    const input = campo()!
    input.value = texto
    input.dispatchEvent(new G.Event('input', { bubbles: true }))
  }
  function tecla(key: string) {
    campo()!.dispatchEvent(new G.KeyboardEvent('keydown', { key, bubbles: true }))
  }
  async function abrir_edicao(indice: number) {
    ;(doc.querySelectorAll('[data-testid="renomear-voz-gerenciar"]')[indice] as ElementoDom).click()
    await flushPromises()
  }

  it('renomear: lápis abre o campo com o nome atual, Salvar chama a API, recarrega e emite', async () => {
    const w = await abrir()
    await abrir_edicao(1)
    expect(campo()?.value).toBe('Minha voz')
    digitar('Voz nova')
    await flushPromises()
    api.listar_vozes_locais.mockResolvedValue([VOZES[1], { ...VOZES[0], nome: 'Voz nova' }])
    doc.querySelector('[data-testid="salvar-renomear-voz"]')!.click()
    await flushPromises()
    expect(api.renomear_voz_local).toHaveBeenCalledWith('abc', 'Voz nova')
    expect(api.listar_vozes_locais).toHaveBeenCalledTimes(2)
    expect(w.emitted('vozes-alteradas')).toHaveLength(1)
    expect(campo()).toBeNull()
    expect(linhas()[1]!.textContent).toContain('Voz nova')
    w.unmount()
  })

  it('renomear: Enter salva', async () => {
    const w = await abrir()
    await abrir_edicao(0)
    digitar('Aninha')
    await flushPromises()
    tecla('Enter')
    await flushPromises()
    expect(api.renomear_voz_local).toHaveBeenCalledWith('padrao-adulto_f1', 'Aninha')
    w.unmount()
  })

  it('renomear: erro 409 aparece e o campo continua aberto com o texto digitado', async () => {
    api.renomear_voz_local.mockRejectedValue(new Error('Já existe uma voz chamada Ana.'))
    const w = await abrir()
    await abrir_edicao(1)
    digitar('Ana')
    await flushPromises()
    doc.querySelector('[data-testid="salvar-renomear-voz"]')!.click()
    await flushPromises()
    expect(doc.querySelector('[data-testid="erro-gerenciar-vozes"]')?.textContent).toContain('Já existe uma voz chamada Ana.')
    expect(campo()?.value).toBe('Ana')
    expect(w.emitted('vozes-alteradas')).toBeUndefined()
    w.unmount()
  })

  it('renomear: Esc e Cancelar fecham sem chamar a API; uma linha em edição por vez', async () => {
    const w = await abrir()
    await abrir_edicao(1)
    await abrir_edicao(0)
    expect(doc.querySelectorAll('[data-testid="campo-renomear-voz"]')).toHaveLength(1)
    expect(campo()?.value).toBe('Ana')
    tecla('Escape')
    await flushPromises()
    expect(campo()).toBeNull()
    await abrir_edicao(1)
    doc.querySelector('[data-testid="cancelar-renomear-voz"]')!.click()
    await flushPromises()
    expect(campo()).toBeNull()
    expect(api.renomear_voz_local).not.toHaveBeenCalled()
    w.unmount()
  })
})
