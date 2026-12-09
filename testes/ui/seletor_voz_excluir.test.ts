// vozes-padrao · 4.6 · Excluir voz pelo seletor (spec telas-projeto "Excluir voz no seletor":
// Apagar com confirmação e Voz em uso). Só aparece com a prop `excluir`.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import SeletorVoz from '../../frontend/src/componentes/voz/seletor_voz.vue'
import type { VozSeletor } from '../../frontend/src/componentes/voz/ordem_vozes'

interface ElementoDom { click(): void; textContent: string | null }
const doc = (globalThis as unknown as { document: { body: unknown; querySelector(s: string): ElementoDom | null; querySelectorAll(s: string): ArrayLike<ElementoDom> } }).document

const { excluir_voz_local } = vi.hoisted(() => ({ excluir_voz_local: vi.fn() }))
vi.mock('../../frontend/src/api', async (original) => ({
  ...(await original<object>()),
  excluir_voz_local,
}))

beforeEach(() => {
  excluir_voz_local.mockReset().mockResolvedValue(undefined)
})

const items: VozSeletor[] = [
  { id: 'voxcpm/padrao-idoso_m1', nome: 'Vovô sábio', genero: 'masculino', origem: 'design', padrao: true },
  { id: 'voxcpm/abc', nome: 'Minha voz', genero: 'feminino', origem: 'design', padrao: false },
]

async function abrir_lista(props: Record<string, unknown>) {
  const w = montar(SeletorVoz, { props: { label: 'Voz', modelValue: null, items, ...props }, attachTo: doc.body } as never)
  await w.get('.v-field').trigger('mousedown')
  await flushPromises()
  return w
}

const botoes_excluir = () => Array.from(doc.querySelectorAll('[data-testid="excluir-voz"]'))

describe('seletor_voz: excluir', () => {
  it('sem a prop excluir, não há lixeira', async () => {
    const w = await abrir_lista({})
    expect(botoes_excluir()).toHaveLength(0)
    w.unmount()
  })

  it('Apagar com confirmação: chama a API com o id sem prefixo e avisa o pai', async () => {
    const w = await abrir_lista({ excluir: true })
    expect(botoes_excluir()).toHaveLength(2)
    botoes_excluir()[1]!.click()
    await flushPromises()
    expect(doc.querySelector('[data-testid="confirmar-exclusao"]')?.textContent).toContain('Minha voz')
    expect(excluir_voz_local).not.toHaveBeenCalled()
    doc.querySelector('[data-testid="confirmar-exclusao-sim"]')!.click()
    await flushPromises()
    expect(excluir_voz_local).toHaveBeenCalledWith('abc')
    expect(w.emitted('vozes-alteradas')).toHaveLength(1)
    w.unmount()
  })

  it('Voz em uso: mostra a mensagem do backend e não avisa o pai', async () => {
    excluir_voz_local.mockRejectedValue(new Error('A voz "Vovô sábio" está em uso: narrador do projeto "Lendas".'))
    const w = await abrir_lista({ excluir: true })
    botoes_excluir()[0]!.click()
    await flushPromises()
    doc.querySelector('[data-testid="confirmar-exclusao-sim"]')!.click()
    await flushPromises()
    expect(excluir_voz_local).toHaveBeenCalledWith('padrao-idoso_m1')
    expect(w.text()).toContain('está em uso: narrador do projeto "Lendas"')
    expect(w.emitted('vozes-alteradas')).toBeUndefined()
    w.unmount()
  })
})
