// voz-provedores · 2.2 · Seletor e ordem por metadados (D2/D7): chip de provedor, origem e idioma,
// ordem pt-BR com Kokoro antes de ElevenLabs, selecionada de outro gênero e alerta de troca de provedor.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import SeletorVoz from '../../frontend/src/componentes/voz/seletor_voz.vue'
import { limpar_cache_previas } from '../../frontend/src/componentes/voz/previa_voz'
import {
  muda_provedor, normalizar_id_voz, separar_provedor_voz, vozes_do_seletor, type VozSeletor,
} from '../../frontend/src/componentes/voz/ordem_vozes'

interface ElementoDom { click(): void; textContent: string | null }
const doc = (globalThis as unknown as { document: { body: unknown; querySelectorAll(s: string): ArrayLike<ElementoDom> } }).document
const textos = (sel: string) => Array.from(doc.querySelectorAll(sel)).map((e) => e.textContent?.trim())

const { previa_voz } = vi.hoisted(() => ({ previa_voz: vi.fn() }))
vi.mock('../../frontend/src/api', async (original) => ({
  ...(await original<object>()),
  previa_voz,
}))

const play = vi.fn(async () => {})
class AudioFalso {
  src = ''
  play = play
  pause = vi.fn()
}

beforeEach(() => {
  limpar_cache_previas()
  previa_voz.mockReset().mockResolvedValue(new Blob(['x']))
  play.mockClear()
  vi.stubGlobal('Audio', AudioFalso)
  URL.createObjectURL = vi.fn(() => 'blob:falso')
})

const v = (id: string, genero: VozSeletor['genero'], extra: Partial<VozSeletor> = {}): VozSeletor => ({ id, nome: id, genero, ...extra })

// Cenário "Filtro e ordem" da spec (kokoro/pm_alex entra no catálogo como masculina).
const BANCO: VozSeletor[] = [
  v('kokoro/af_heart', 'feminino'),
  v('kokoro/pf_dora', 'feminino'),
  v('eleven/abc123', 'feminino', { provedor: 'eleven', idioma: 'pt-BR', origem: 'clonada' }),
  v('kokoro/pf_dora:60+if_sara:40', 'feminino'),
  v('kokoro/xx', null),
  v('kokoro/pm_alex', 'masculino'),
]
const ORDEM_SPEC = ['kokoro/pf_dora', 'kokoro/pf_dora:60+if_sara:40', 'eleven/abc123', 'kokoro/af_heart', 'kokoro/pm_alex']
const ids = (l: VozSeletor[]) => l.map((x) => x.id)

function abrir(props: Record<string, unknown>) {
  return montar(SeletorVoz, { props: { label: 'Voz', ...props }, attachTo: doc.body } as never)
}

describe('provedor do id', () => {
  it('eleven/ é ElevenLabs; kokoro/ e id legado sem barra são Kokoro', () => {
    expect(['eleven/abc123', 'kokoro/pf_dora', 'pf_dora', 'pf_dora:60+if_sara:40', 'pm_alex@tom+3'].map(separar_provedor_voz))
      .toEqual(['eleven', 'kokoro', 'kokoro', 'kokoro', 'kokoro'])
    expect(normalizar_id_voz('pf_dora')).toBe('kokoro/pf_dora')
    expect(normalizar_id_voz('eleven/abc123')).toBe('eleven/abc123')
  })
})

describe('vozes_do_seletor por metadados', () => {
  it('filtro_e_ordem: exatamente como no cenário da spec', () => {
    expect(ids(vozes_do_seletor(BANCO, 'feminino', 'kokoro/pm_alex'))).toEqual(ORDEM_SPEC)
  })

  it('selecionada legada (sem prefixo) de outro gênero continua visível', () => {
    expect(ids(vozes_do_seletor(BANCO, 'feminino', 'pm_alex'))).toEqual(ORDEM_SPEC)
  })

  it('sem gênero: todas, pt primeiro (Kokoro antes de ElevenLabs) e idioma desconhecido no fim', () => {
    expect(ids(vozes_do_seletor(BANCO, null, null))).toEqual([
      'kokoro/pf_dora', 'kokoro/pf_dora:60+if_sara:40', 'kokoro/pm_alex', 'eleven/abc123', 'kokoro/af_heart', 'kokoro/xx',
    ])
  })
})

describe('seletor_voz com provedores', () => {
  it('lista do componente segue a ordem da spec', async () => {
    const w = abrir({ modelValue: 'kokoro/pm_alex', items: BANCO, genero: 'feminino' })
    await w.get('.v-field').trigger('mousedown')
    await flushPromises()
    expect(textos('.v-list-item-title')).toEqual(ORDEM_SPEC)
    w.unmount()
  })

  it('etiquetas por origem, idioma e chip de provedor', async () => {
    const items: VozSeletor[] = [
      v('kokoro/pf_dora', 'feminino', { provedor: 'kokoro', idioma: 'pt-BR', origem: 'original' }),
      v('kokoro/pf_dora:60+if_sara:40', 'feminino', { provedor: 'kokoro', idioma: 'pt-BR', origem: 'mistura' }),
      v('kokoro/pm_alex@tom+3', 'masculino', { provedor: 'kokoro', idioma: 'pt-BR', origem: 'ajuste' }),
      v('eleven/abc123', 'feminino', { provedor: 'eleven', idioma: 'pt-BR', origem: 'clonada' }),
      v('kokoro/af_heart', 'feminino'),
      v('eleven/zzz', 'feminino', { provedor: 'eleven', idioma: null, origem: 'biblioteca' }),
    ]
    const w = abrir({ modelValue: 'kokoro/pf_dora', items })
    await w.get('.v-field').trigger('mousedown')
    await flushPromises()
    expect(textos('.v-list-item-title')).toEqual([
      'kokoro/pf_dora', 'kokoro/pf_dora:60+if_sara:40', 'kokoro/pm_alex@tom+3', 'eleven/abc123', 'kokoro/af_heart', 'eleven/zzz',
    ])
    expect(textos('[data-testid="origem-voz"]')).toEqual(['Original', 'Mistura', 'Ajuste', 'Clonada', 'Original', 'Biblioteca'])
    expect(textos('[data-testid="provedor-voz"]')).toEqual(['Local', 'Local', 'Local', 'ElevenLabs', 'Local', 'ElevenLabs'])
    expect(textos('[data-testid="idioma-voz"]')).toEqual(['Português', 'Português', 'Português', 'Português', 'Inglês EUA', 'Outro idioma'])
    w.unmount()
  })

  it('etiquetas de ids legados sem metadados vêm do id do Kokoro', async () => {
    const items: VozSeletor[] = [v('pf_dora', 'feminino'), v('pf_dora:60+if_sara:40@tom+3', 'feminino'), v('pm_alex@tom+3', 'masculino'), v('xx', null)]
    const w = abrir({ modelValue: null, items })
    await w.get('.v-field').trigger('mousedown')
    await flushPromises()
    expect(textos('[data-testid="origem-voz"]')).toEqual(['Original', 'Mistura', 'Ajuste', 'Original'])
    expect(textos('[data-testid="provedor-voz"]')).toEqual(['Local', 'Local', 'Local', 'Local'])
    expect(textos('[data-testid="idioma-voz"]')).toEqual(['Português', 'Português', 'Português', 'Outro idioma'])
    w.unmount()
  })

  it('play de uma opção ElevenLabs chama a prévia com o id qualificado sem mudar a seleção', async () => {
    const w = abrir({ modelValue: 'kokoro/pf_dora', items: BANCO })
    await w.get('.v-field').trigger('mousedown')
    await flushPromises()
    const botoes = Array.from(doc.querySelectorAll('[data-testid="previa-opcao"]'))
    const i = textos('.v-list-item-title').indexOf('eleven/abc123')
    botoes[i].click()
    await flushPromises()
    expect(previa_voz).toHaveBeenCalledWith('eleven/abc123')
    expect(play).toHaveBeenCalledTimes(1)
    expect(w.emitted('update:modelValue')).toBeUndefined()
    expect((w.props() as { modelValue: unknown }).modelValue).toBe('kokoro/pf_dora')
    w.unmount()
  })
})

describe('seletor_voz continuidade entre provedores', () => {
  const dono = { chave: 'p-lia', nome: 'Lia' }
  const uso = (vozes_do_audio: string[]) => [
    { dono: 'p-lia', nome: 'Lia', voz: 'pf_dora', episodios_com_audio: [1], vozes_do_audio },
  ]
  const items = [v('kokoro/pf_dora', 'feminino'), v('kokoro/pf_sara', 'feminino'), v('eleven/abc123', 'feminino', { provedor: 'eleven' })]

  it('id legado do áudio e id qualificado são a mesma voz: sem alerta', () => {
    const w = abrir({ modelValue: 'kokoro/pf_dora', items, dono, uso: uso(['pf_dora']) })
    expect(w.find('[data-testid="alerta-continuidade"]').exists()).toBe(false)
    w.unmount()
  })

  it('sem vozes_do_audio: a voz estabelecida legada também é normalizada', () => {
    const w = abrir({ modelValue: 'kokoro/pf_dora', items, dono, uso: uso([]) })
    expect(w.find('[data-testid="alerta-continuidade"]').exists()).toBe(false)
    w.unmount()
  })

  it('troca de provedor: o alerta cita o episódio e avisa que as cenas ficarão desatualizadas', async () => {
    const w = abrir({ modelValue: 'kokoro/pf_dora', items, dono, uso: uso(['pf_dora']) })
    await w.setProps({ modelValue: 'eleven/abc123' })
    expect(w.get('[data-testid="alerta-continuidade"]').text()).toBe(
      'Lia já fala com outra voz no episódio 1. Trocar muda a voz que o público já conhece. '
      + 'As cenas com áudio ficarão desatualizadas e precisarão ser geradas de novo.',
    )
    w.unmount()
  })

  it('troca dentro do mesmo provedor: alerta sem o aviso de cenas desatualizadas', async () => {
    const w = abrir({ modelValue: 'kokoro/pf_dora', items, dono, uso: uso(['pf_dora']) })
    await w.setProps({ modelValue: 'kokoro/pf_sara' })
    const texto = w.get('[data-testid="alerta-continuidade"]').text()
    expect(texto).toContain('no episódio 1')
    expect(texto).not.toContain('desatualizadas')
    w.unmount()
  })
})

describe('seletor_voz com valor salvo legado', () => {
  const dono = { chave: 'p-lia', nome: 'Lia' }
  const uso = [{ dono: 'p-lia', nome: 'Lia', voz: 'pf_dora', episodios_com_audio: [1], vozes_do_audio: ['pf_dora'] }]
  const items = [
    { id: 'kokoro/pf_dora', nome: 'Dora', genero: 'feminino' as const, provedor: 'kokoro' as const },
    { id: 'eleven/abc123', nome: 'Ana', genero: 'feminino' as const, provedor: 'eleven' as const },
  ]

  it('modelValue pf_dora com o item kokoro/pf_dora: o campo mostra "Dora" e não há alerta', () => {
    const w = abrir({ modelValue: 'pf_dora', items, dono, uso })
    expect(w.get('.v-select__selection-text').text()).toBe('Dora')
    expect(w.findComponent({ name: 'VSelect' }).props('modelValue')).toBe('kokoro/pf_dora')
    expect(w.find('[data-testid="alerta-continuidade"]').exists()).toBe(false)
    w.unmount()
  })

  it('selecionar de novo a mesma voz não emite troca; outra voz emite o id do catálogo', () => {
    const w = abrir({ modelValue: 'pf_dora', items, dono, uso })
    const select = w.findComponent({ name: 'VSelect' })
    select.vm.$emit('update:modelValue', 'kokoro/pf_dora')
    expect(w.emitted('update:modelValue')).toBeUndefined()
    select.vm.$emit('update:modelValue', 'eleven/abc123')
    expect(w.emitted('update:modelValue')).toEqual([['eleven/abc123']])
    w.unmount()
  })
})

// vozes-gratis · 4.1 · Provedor VoxCPM2 (design D6): chip "Local (VoxCPM2)" e ordem junto das vozes locais.
describe('seletor_voz com o VoxCPM2', () => {
  const items: VozSeletor[] = [
    v('eleven/abc123', 'feminino', { provedor: 'eleven', idioma: 'pt-BR', origem: 'clonada' }),
    v('voxcpm/lia', 'feminino', { provedor: 'voxcpm', idioma: 'pt-BR', origem: 'design' }),
    v('kokoro/pf_dora', 'feminino', { provedor: 'kokoro', idioma: 'pt-BR', origem: 'original' }),
  ]

  it('voxcpm/ é VoxCPM2 e troca de Kokoro para VoxCPM2 muda o provedor', () => {
    expect(separar_provedor_voz('voxcpm/lia')).toBe('voxcpm')
    expect(normalizar_id_voz('voxcpm/lia')).toBe('voxcpm/lia')
    expect(muda_provedor('voxcpm/lia', ['pf_dora'])).toBe(true)
    expect(muda_provedor('voxcpm/lia', ['voxcpm/ana'])).toBe(false)
  })

  it('VoxCPM2 em português fica junto das locais, antes do ElevenLabs', () => {
    expect(ids(vozes_do_seletor(items, 'feminino', null))).toEqual(['voxcpm/lia', 'kokoro/pf_dora', 'eleven/abc123'])
  })

  it('o chip de provedor mostra "Local (VoxCPM2)"', async () => {
    const w = abrir({ modelValue: 'kokoro/pf_dora', items })
    await w.get('.v-field').trigger('mousedown')
    await flushPromises()
    expect(textos('.v-list-item-title')).toEqual(['voxcpm/lia', 'kokoro/pf_dora', 'eleven/abc123'])
    expect(textos('[data-testid="provedor-voz"]')).toEqual(['Local (VoxCPM2)', 'Local', 'ElevenLabs'])
    expect(textos('[data-testid="origem-voz"]')).toEqual(['Design', 'Original', 'Clonada'])
    w.unmount()
  })
})
