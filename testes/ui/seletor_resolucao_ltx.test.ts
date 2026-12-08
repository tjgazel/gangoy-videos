// Seletor da resolução do vídeo com movimento (LTX): mostra as opções, marca a atual,
// grava ao trocar (PUT) e exibe o erro do PUT. Usa fetch fake com o cliente real api.ts.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import SeletorResolucaoLtx from '../../frontend/src/componentes/seletor_resolucao_ltx.vue'
import { obter_resolucao_ltx, definir_resolucao_ltx } from '../../frontend/src/api'

const opcoes = ['832x480', '960x544', '1216x704']

function fake_fetch(put_ok: boolean) {
  const mock = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      return put_ok
        ? { ok: true, status: 200, statusText: '', json: async () => ({ resolucao_ltx: '1216x704', opcoes }) }
        : { ok: false, status: 400, statusText: '', json: async () => ({ erro: 'Resolução inválida.', sugestao: 'Use uma das opções.' }) }
    }
    return { ok: true, status: 200, statusText: '', json: async () => ({ resolucao_ltx: '960x544', opcoes }) }
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

const props = { carregar: obter_resolucao_ltx, gravar: definir_resolucao_ltx }

describe('seletor_resolucao_ltx', () => {
  it('mostra as três opções com a atual marcada e grava ao trocar', async () => {
    const mock = fake_fetch(true)
    const wrapper = montar(SeletorResolucaoLtx, { props })
    await flushPromises()
    const radios = wrapper.findAll('input[type="radio"]')
    expect(radios).toHaveLength(3)
    expect(wrapper.text()).toContain('Resolução do vídeo com movimento (LTX)')
    expect(wrapper.text()).toContain('832x480 (leve)')
    expect(wrapper.text()).toContain('960x544 (padrão)')
    expect(wrapper.text()).toContain('1216x704 (melhor; exige mais VRAM)')
    expect((radios[1].element as { checked: boolean }).checked).toBe(true)

    await radios[2].setValue(true)
    await flushPromises()
    const put = mock.mock.calls.find(([, init]) => init?.method === 'PUT')
    expect(put).toBeTruthy()
    expect(JSON.parse(String(put![1]!.body))).toEqual({ resolucao_ltx: '1216x704' })
    expect((wrapper.findAll('input[type="radio"]')[2].element as { checked: boolean }).checked).toBe(true)
  })

  it('mostra o erro quando o PUT falha', async () => {
    fake_fetch(false)
    const wrapper = montar(SeletorResolucaoLtx, { props })
    await flushPromises()
    await wrapper.findAll('input[type="radio"]')[2].setValue(true)
    await flushPromises()
    expect(wrapper.find('[data-testid="resolucao-erro"]').text()).toContain('Resolução inválida.')
  })
})
