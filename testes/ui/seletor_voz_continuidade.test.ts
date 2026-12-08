// episodio-editavel · 4.5 · seletor_voz: marcador do dono, "usada por <nome>" e alerta de continuidade.
import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import SeletorVoz from '../../frontend/src/componentes/voz/seletor_voz.vue'

interface ElementoDom { click(): void; textContent: string | null }
const doc = (globalThis as unknown as { document: { body: unknown; querySelectorAll(s: string): ArrayLike<ElementoDom> } }).document

const items = [
  { id: 'pf_dora', nome: 'Dora' },
  { id: 'pf_sara', nome: 'Sara' },
  { id: 'pm_alex', nome: 'Alex' },
]
const dono = { chave: 'p-lia', nome: 'Lia' }
function uso(episodios: number[], vozes_do_audio: string[] = ['pf_dora']) {
  return [
    { dono: 'p-lia', nome: 'Lia', voz: 'pf_dora', episodios_com_audio: episodios, vozes_do_audio },
    { dono: 'p-tomas', nome: 'Tomás', voz: 'pm_alex', episodios_com_audio: [], vozes_do_audio: [] },
  ]
}

function montar_seletor(extra: Record<string, unknown>) {
  return montar(SeletorVoz, {
    props: { modelValue: 'pf_dora', items, label: 'Voz', dono, ...extra },
    attachTo: doc.body,
  } as never)
}

describe('seletor_voz continuidade', () => {
  it('mostra o marcador do dono e "usada por" na opção de outro dono', async () => {
    const w = montar_seletor({ uso: uso([]) })
    expect(w.get('[data-testid="marcador-dono"]').text()).toContain('Voz de Lia')
    await w.get('.v-field').trigger('mousedown')
    await flushPromises()
    const textos = Array.from(doc.querySelectorAll('[data-testid="usada-por"]')).map((e) => e.textContent?.trim())
    expect(textos).toEqual(['usada por Tomás'])
    w.unmount()
  })

  it('alerta sem bloqueio: troca de voz com episódios com áudio avisa e ainda emite', async () => {
    const w = montar_seletor({ uso: uso([1]) })
    expect(w.find('[data-testid="alerta-continuidade"]').exists()).toBe(false)
    await w.setProps({ modelValue: 'pf_sara' })
    expect(w.get('[data-testid="alerta-continuidade"]').text()).toBe(
      'Lia já fala com outra voz no episódio 1. Trocar muda a voz que o público já conhece.',
    )
    const select = w.findComponent({ name: 'VSelect' })
    select.vm.$emit('update:modelValue', 'pf_sara')
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['pf_sara'])
    w.unmount()
  })

  it('o alerta continua depois que a tela salva e recarrega o uso com a voz nova', async () => {
    const w = montar_seletor({ uso: uso([1]) })
    await w.setProps({ modelValue: 'pf_sara' })
    const recarregado = uso([1]).map((u) => (u.dono === 'p-lia' ? { ...u, voz: 'pf_sara' } : u))
    await w.setProps({ uso: recarregado })
    expect(w.find('[data-testid="alerta-continuidade"]').text()).toContain('no episódio 1')
    w.unmount()
  })

  it('lista de episódios formatada em pt-BR', async () => {
    const w = montar_seletor({ uso: uso([1, 2, 3]), modelValue: 'pf_sara' })
    expect(w.get('[data-testid="alerta-continuidade"]').text()).toContain('episódios 1, 2 e 3.')
    w.unmount()
  })

  it('voz nova sem episódios com áudio: sem alerta', () => {
    const w = montar_seletor({ uso: uso([]), modelValue: 'pf_sara' })
    expect(w.find('[data-testid="alerta-continuidade"]').exists()).toBe(false)
    w.unmount()
  })

  it('ignorar_episodio desconta o episódio atual', () => {
    const w = montar_seletor({ uso: uso([1]), modelValue: 'pf_sara', ignorar_episodio: 1 })
    expect(w.find('[data-testid="alerta-continuidade"]').exists()).toBe(false)
    w.unmount()
  })

  it('voz escolhida igual à do áudio: sem alerta, mesmo diferente da voz atual do uso', () => {
    const w = montar_seletor({ uso: uso([1], ['pf_sara']), modelValue: 'pf_sara' })
    expect(w.find('[data-testid="alerta-continuidade"]').exists()).toBe(false)
    w.unmount()
  })

  it('voz diferente da do áudio: alerta, mesmo depois de recarregar o uso com a voz nova', async () => {
    const w = montar_seletor({ uso: uso([1], ['pf_dora']) })
    await w.setProps({ modelValue: 'pf_sara' })
    const recarregado = uso([1], ['pf_dora']).map((u) => (u.dono === 'p-lia' ? { ...u, voz: 'pf_sara' } : u))
    await w.setProps({ uso: recarregado })
    expect(w.get('[data-testid="alerta-continuidade"]').text()).toContain('no episódio 1')
    w.unmount()
  })

  it('sem vozes_do_audio (áudios antigos): usa a voz estabelecida como reserva', async () => {
    const w = montar_seletor({ uso: uso([1], []) })
    expect(w.find('[data-testid="alerta-continuidade"]').exists()).toBe(false)
    await w.setProps({ modelValue: 'pf_sara' })
    expect(w.find('[data-testid="alerta-continuidade"]').exists()).toBe(true)
    w.unmount()
  })
})
