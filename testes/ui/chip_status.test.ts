// Tarefa 2.1 · mapa de status e chip_status (design-estudio: status sempre com texto, ícone e cor).
import { mdiAlertCircle } from '@mdi/js'
import { describe, expect, it } from 'vitest'
import chip_status from '../../frontend/src/componentes/base/chip_status.vue'
import { STATUS_UI, rotulo_job } from '../../frontend/src/rotulos'
import { montar } from './montar'

describe('chip_status', () => {
  it('chip de erro mostra texto, ícone e cor', () => {
    const wrapper = montar(chip_status, { props: { status: 'erro' } })

    expect(wrapper.text()).toContain('Erro')
    expect(wrapper.html()).toContain(mdiAlertCircle)
    expect(wrapper.classes().join(' ')).toContain('error')
  })

  it('status fora do mapa mostra o próprio valor', () => {
    const wrapper = montar(chip_status, { props: { status: 'xyz' } })

    expect(wrapper.text()).toContain('xyz')
  })

  it('STATUS_UI cobre status de job e de etapa', () => {
    for (const s of ['pendente', 'executando', 'concluido', 'erro', 'interrompido', 'bloqueada', 'andamento', 'pronta']) {
      expect(STATUS_UI[s], s).toBeDefined()
      expect(STATUS_UI[s].texto.length).toBeGreaterThan(0)
    }
  })

  it('rotulo_job traduz nomes conhecidos', () => {
    expect(rotulo_job('sintetizar_voz')).toBe('Sintetizando voz')
    expect(rotulo_job('gerar_enredo')).toBe('Gerando roteiro')
    expect(rotulo_job('estudar_video')).toBe('Estudando vídeo de referência')
    expect(rotulo_job('resumir_canal')).toBe('Resumindo o canal de referência')
    expect(rotulo_job('outro')).toBe('outro')
  })
})
