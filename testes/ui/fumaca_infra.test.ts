// Fumaça da infraestrutura de teste de componente (happy-dom + Vuetify).
import { describe, expect, it } from 'vitest'
import { VBtn } from 'vuetify/components'
import { esquema_erro } from '@compartilhado/contratos/erro'
import { espioes, montar, sem_lixo } from './montar'

describe('infra de teste de componente', () => {
  it('monta um v-btn com Vuetify', () => {
    const wrapper = montar(VBtn, { slots: { default: 'Salvar' } })
    expect(wrapper.find('button').exists()).toBe(true)
    expect(wrapper.text()).toContain('Salvar')
    expect(sem_lixo(wrapper)).toEqual([])
    expect(espioes.erro).not.toHaveBeenCalled()
    expect(espioes.aviso).not.toHaveBeenCalled()
  })

  it('alias @compartilhado resolve', () => {
    const ok = esquema_erro.safeParse({
      erro: 'x',
      sugestao: 'y',
      problemas: [{ campo: 'titulo', mensagem: 'm' }],
      faltantes: [2],
    })
    expect(ok.success).toBe(true)
    expect(esquema_erro.safeParse({ erro: 'x', extra: 1 }).success).toBe(false)
  })
})
