// executor-jobs · 4.5 · progresso_job: rótulo amigável, porcentagem, etapa e cancelar.
import { describe, expect, it } from 'vitest'
import ProgressoJob from '../../frontend/src/componentes/base/progresso_job.vue'
import { rotulo_referencia } from '../../frontend/src/rotulos'
import { montar } from './montar'

const job = (extra: Record<string, unknown> = {}) => ({
  id: 'j1',
  nome: 'render_video',
  gpu: null,
  prioridade: 'batch',
  status: 'executando',
  mensagem: null,
  sugestao: null,
  referencia: 'video:p1:cena_2',
  progresso: 35,
  etapa: 'Gerando quadros',
  cancelado_em: null,
  ...extra,
})

describe('progresso_job', () => {
  it('job executando mostra rótulo, porcentagem, etapa e o botão cancelar', async () => {
    const wrapper = montar(ProgressoJob, { props: { job: job() } })

    expect(wrapper.text()).toContain('Vídeo · cena 2')
    expect(wrapper.text()).toContain('35%')
    expect(wrapper.text()).toContain('Gerando quadros')
    const botao = wrapper.get('[aria-label="Cancelar Vídeo · cena 2"]')
    await botao.trigger('click')
    expect(wrapper.emitted('cancelar')).toHaveLength(1)
  })

  it('job concluído não mostra o botão de cancelar', () => {
    const wrapper = montar(ProgressoJob, { props: { job: job({ status: 'concluido', progresso: 100 }) } })

    expect(wrapper.find('[aria-label^="Cancelar"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Concluído')
  })

  it('interrompido com cancelado_em mostra "Cancelado"', () => {
    const wrapper = montar(ProgressoJob, {
      props: { job: job({ status: 'interrompido', cancelado_em: 1700000000000 }) },
    })

    expect(wrapper.text()).toContain('Cancelado')
    expect(wrapper.text()).not.toContain('Interrompido')
    expect(wrapper.find('[aria-label^="Cancelar"]').exists()).toBe(false)
  })

  it('rotula as demais referências e cai no nome do job sem referência', () => {
    expect(rotulo_referencia('imagem:p1:cena_2', 'render_imagem')).toBe('Imagem · cena 2')
    expect(rotulo_referencia('voz:p1:cena_3', 'sintetizar_voz')).toBe('Voz · cena 3')
    expect(rotulo_referencia('export:p1:final', 'exportar')).toBe('Exportação final')
    expect(rotulo_referencia('enredo:p1', 'gerar_enredo')).toBe('Roteiro')
    expect(rotulo_referencia(null, 'render_video')).toBe('Gerando vídeo')
  })
})
