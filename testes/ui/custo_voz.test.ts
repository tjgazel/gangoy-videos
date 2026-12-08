// voz-provedores · 2.5 · Custo da voz visível (spec telas-projeto): cartão com caracteres por provedor,
// créditos, reais, cota e restante; alerta em 80%; o lote do episódio com voz paga pede confirmação
// e só então reenvia com `confirmar_custo: true` (cancelar não chama a API de novo).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

const CUSTO = {
  mes: '2026-12',
  previsto: { caracteres: 10000, por_provedor: { kokoro: 3000, eleven: 7000 }, creditos: 7000, reais: 10.5 },
  realizado: { caracteres: 2000, creditos: 2000, reais: 3 },
  previas: { caracteres: 0, creditos: 0, reais: 0 },
  cota: { creditos: 30000, usados: 2000, restante: 28000, percentual: 7, alerta: false },
}
const CUSTO_80 = {
  ...CUSTO,
  realizado: { caracteres: 24000, creditos: 24000, reais: 36 },
  cota: { creditos: 30000, usados: 24000, restante: 6000, percentual: 80, alerta: true },
}

const api = vi.hoisted(() => ({
  custo_voz: vi.fn(),
  gerar_pendente_episodio: vi.fn(),
  gerar_episodio: vi.fn(async () => ({ jobs: [] })),
  completar_traducoes: vi.fn(async () => ({ jobs: [] })),
  obter_previa_episodio: vi.fn(async () => ({ cenas: [] })),
}))
vi.mock('../../frontend/src/api', () => api)
const fila = vi.hoisted(() => ({ aplicar: vi.fn() }))
vi.mock('../../frontend/src/stores/fila', () => ({
  useFilaStore: () => ({ jobs: [], aplicar: fila.aplicar, observar: () => () => {} }),
}))
vi.mock('../../frontend/src/stores/projeto_atual', () => ({ useProjetoAtualStore: () => ({ recarregar: vi.fn() }) }))

import CustoVoz from '../../frontend/src/componentes/voz/custo_voz.vue'
import { avisar_previa_feita } from '../../frontend/src/componentes/voz/sinal_previas'
import CabecalhoEpisodio from '../../frontend/src/componentes/projeto/cabecalho_episodio.vue'

// Texto com espaços normalizados (o Intl usa espaço não separável em "R$ 10,50").
const texto = (t: string): string => t.replace(/\s+/g, ' ')
// Tipos mínimos do DOM (o tsconfig dos testes não inclui a lib "dom").
interface No { textContent: string | null; click(): void }
interface Corpo { querySelectorAll(s: string): ArrayLike<No> }
const corpo = (): Corpo => (globalThis as unknown as { document: { body: Corpo } }).document.body
// O diálogo é teleportado para o body; vale o último (o da montagem atual).
const no_corpo = (id: string): No | null => {
  const todos = corpo().querySelectorAll(`[data-testid="${id}"]`)
  return todos.length > 0 ? todos[todos.length - 1] : null
}

beforeEach(() => {
  vi.clearAllMocks()
  api.custo_voz.mockResolvedValue(CUSTO)
})

describe('custo_voz · cartão', () => {
  it('Cartão de custo: 10.000 caracteres (7.000 eleven + 3.000 kokoro) mostra pagos, créditos, reais e restante', async () => {
    const w = montar(CustoVoz, { props: { projeto_id: 'p1' } })
    await flushPromises()
    expect(api.custo_voz).toHaveBeenCalledWith('p1')
    const t = texto(w.find('[data-testid="custo-voz"]').text())
    expect(texto(w.find('[data-testid="custo-voz-pagos"]').text())).toContain('7.000')
    expect(texto(w.find('[data-testid="custo-voz-kokoro"]').text())).toContain('3.000')
    expect(texto(w.find('[data-testid="custo-voz-creditos"]').text())).toContain('7.000')
    expect(texto(w.find('[data-testid="custo-voz-reais"]').text())).toContain('R$ 10,50')
    expect(texto(w.find('[data-testid="custo-voz-restante"]').text())).toContain('28.000')
    expect(t).toContain('30.000')
    expect(w.find('[data-testid="custo-voz-alerta"]').exists()).toBe(false)
  })

  it('Aviso de 80%: mostra o alerta de cota e a sugestão de usar Kokoro ou revisar o plano', async () => {
    api.custo_voz.mockResolvedValue(CUSTO_80)
    const w = montar(CustoVoz, { props: { projeto_id: 'p1' } })
    await flushPromises()
    const alerta = w.find('[data-testid="custo-voz-alerta"]')
    expect(alerta.exists()).toBe(true)
    expect(alerta.text()).toContain('80%')
    expect(alerta.text()).toContain('Kokoro')
    expect(alerta.text()).toMatch(/revis/i)
  })

  it('sem prévias no mês não mostra a linha de prévias', async () => {
    const w = montar(CustoVoz, { props: { projeto_id: 'p1' } })
    await flushPromises()
    expect(w.find('[data-testid="custo-voz-previas"]').exists()).toBe(false)
  })

  it('mostra as prévias do mês e a cota com os créditos usados da conta (não só o realizado)', async () => {
    api.custo_voz.mockResolvedValue({
      ...CUSTO,
      previas: { caracteres: 1500, creditos: 1500, reais: 2.25 },
      cota: { creditos: 30000, usados: 9500, restante: 20500, percentual: 32, alerta: false },
    })
    const w = montar(CustoVoz, { props: { projeto_id: 'p1' } })
    await flushPromises()
    expect(texto(w.find('[data-testid="custo-voz-previas"]').text())).toBe('Prévias (teste de vozes): 1.500 créditos')
    expect(texto(w.find('[data-testid="custo-voz-cota"]').text())).toBe('Cota do mês: 9.500 de 30.000 créditos usados (32%)')
  })

  it('uma prévia feita depois de montar recarrega o cartão (sem reabrir a tela)', async () => {
    api.custo_voz.mockResolvedValue(CUSTO)
    const w = montar(CustoVoz, { props: { projeto_id: 'p1' } })
    await flushPromises()
    expect(w.find('[data-testid="custo-voz-previas"]').exists()).toBe(false)
    api.custo_voz.mockResolvedValue({
      ...CUSTO,
      previas: { caracteres: 112, creditos: 112, reais: 0 },
      cota: { ...CUSTO.cota, usados: 2112, restante: 27888 },
    })
    avisar_previa_feita()
    await flushPromises()
    expect(texto(w.find('[data-testid="custo-voz-previas"]').text())).toContain('112')
    expect(texto(w.find('[data-testid="custo-voz-cota"]').text())).toContain('2.112')
  })

  it('percentual ≥ 80 também alerta, mesmo sem a marca do backend', async () => {
    api.custo_voz.mockResolvedValue({ ...CUSTO_80, cota: { ...CUSTO_80.cota, alerta: false, percentual: 85 } })
    const w = montar(CustoVoz, { props: { projeto_id: 'p1' } })
    await flushPromises()
    expect(w.find('[data-testid="custo-voz-alerta"]').exists()).toBe(true)
  })
})

describe('cabecalho_episodio · confirmação do lote com voz paga', () => {
  const episodio = {
    numero: 1, titulo: 'Título 1', resumo: 'R', cenas: 2, duracao_s: 10, estado: 'pronto', momentos: [], concluido: false,
    memoria: null, final: { existe: false, desatualizado: false },
  }
  const progresso = { cenas: 2, voz_prontas: 0, voz_total: 2, imagens_prontas: 0, videos_prontos: 0, total: 2 }
  const erro_422 = () => Object.assign(new Error('Custo de síntese em lote. Confirme para continuar.'), { status: 422, resumo: CUSTO })

  function montar_cab() {
    return montar(CabecalhoEpisodio, {
      props: { projeto_id: 'p1', episodio, total_episodios: 1, anterior_concluido: true, progresso, pesos_video_ok: true },
    })
  }

  it('422 com resumo abre o diálogo; confirmar reenvia com confirmar_custo: true e aplica os jobs', async () => {
    api.gerar_pendente_episodio
      .mockRejectedValueOnce(erro_422())
      .mockResolvedValueOnce({ jobs: [{ id: 'j1', referencia: 'voz:p1:cena_1' }] })
    const w = montar_cab()
    await w.find('[data-testid="gerar-episodio-inteiro"]').trigger('click')
    await flushPromises()
    const dialogo = no_corpo('dialogo-custo-voz')
    expect(dialogo).not.toBeNull()
    expect(texto(dialogo!.textContent ?? '')).toContain('7.000')
    expect(texto(dialogo!.textContent ?? '')).toContain('R$ 10,50')
    expect(w.find('[data-testid="ep-erro"]').exists()).toBe(false)
    no_corpo('confirmar-custo-voz')!.click()
    await flushPromises()
    expect(api.gerar_pendente_episodio).toHaveBeenCalledTimes(2)
    expect(api.gerar_pendente_episodio).toHaveBeenLastCalledWith('p1', 1, undefined, true)
    expect(fila.aplicar).toHaveBeenCalledWith({ id: 'j1', referencia: 'voz:p1:cena_1' })
  })

  it('cancelar fecha o diálogo e não chama a API de novo', async () => {
    api.gerar_pendente_episodio.mockRejectedValueOnce(erro_422())
    const w = montar_cab()
    await w.find('[data-testid="gerar-episodio-inteiro"]').trigger('click')
    await flushPromises()
    no_corpo('cancelar-custo-voz')!.click()
    await flushPromises()
    expect(api.gerar_pendente_episodio).toHaveBeenCalledTimes(1)
    expect(fila.aplicar).not.toHaveBeenCalled()
  })

  it('"Gerar vozes" (Avançado) com voz paga também confirma, mantendo os tipos', async () => {
    api.gerar_pendente_episodio.mockRejectedValueOnce(erro_422()).mockResolvedValueOnce({ jobs: [] })
    const w = montar_cab()
    await w.find('[data-testid="avancado"]').trigger('click')
    await flushPromises()
    await w.find('[data-testid="gerar-vozes"]').trigger('click')
    await flushPromises()
    no_corpo('confirmar-custo-voz')!.click()
    await flushPromises()
    expect(api.gerar_pendente_episodio).toHaveBeenLastCalledWith('p1', 1, ['voz'], true)
  })
})
