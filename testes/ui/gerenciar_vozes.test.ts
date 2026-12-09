// vozes-padrao · 4.11 · Modal "Gerenciar vozes" da tela Sistema (spec telas-projeto "Vozes na tela
// Sistema" — Gerenciar vozes): todas as vozes, padrão primeiro, com gênero e faixa, ouvir, excluir com
// confirmação (voz em uso mostra o erro) e "Restaurar vozes padrão" só quando falta alguma.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

interface ElementoDom { click(): void; textContent: string | null; hasAttribute(nome: string): boolean }
const doc = (globalThis as unknown as {
  document: { body: unknown; querySelector(s: string): ElementoDom | null; querySelectorAll(s: string): ArrayLike<ElementoDom> }
}).document

const api = vi.hoisted(() => ({
  listar_vozes_locais: vi.fn(),
  excluir_voz_local: vi.fn(),
  obter_vozes_padrao: vi.fn(),
  restaurar_vozes_padrao: vi.fn(),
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
})
