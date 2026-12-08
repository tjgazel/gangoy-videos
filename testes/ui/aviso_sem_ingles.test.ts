// Aviso "sem prompt em inglês" (4.6): mostra o erro do 409, completa as traduções do projeto
// pela fila e emite `concluido` quando o job termina.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'

const api = vi.hoisted(() => ({
  completar_traducoes: vi.fn(async () => ({ jobs: [{ id: 'j1', referencia: 'traducao:p1' }] })),
}))
vi.mock('../../frontend/src/api', () => api)
const fila = vi.hoisted(() => ({
  jobs: [] as Array<Record<string, unknown>>,
  aplicar: vi.fn(),
  cb: null as null | ((job: Record<string, unknown>, anterior?: string) => void),
}))
vi.mock('../../frontend/src/stores/fila', () => ({
  useFilaStore: () => ({
    get jobs() {
      return fila.jobs
    },
    aplicar: fila.aplicar,
    observar: (cb: (job: Record<string, unknown>, anterior?: string) => void) => {
      fila.cb = cb
      return () => {}
    },
  }),
}))
const recarregar = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('../../frontend/src/stores/projeto_atual', () => ({ useProjetoAtualStore: () => ({ recarregar }) }))

import AvisoSemIngles from '../../frontend/src/componentes/projeto/aviso_sem_ingles.vue'

const montar_aviso = () => montar(AvisoSemIngles, { props: { projeto_id: 'p1', mensagem: 'Preencha o prompt em inglês: cena 2.' } })

beforeEach(() => {
  vi.clearAllMocks()
  fila.jobs = []
})

describe('aviso_sem_ingles', () => {
  it('mostra a mensagem e o botão', () => {
    const w = montar_aviso()
    expect(w.text()).toContain('Preencha o prompt em inglês: cena 2.')
    expect(w.text()).toContain('Completar as traduções')
  })

  it('clicar chama completar_traducoes com o id e aplica o job na fila', async () => {
    const w = montar_aviso()
    await w.find('[data-testid="completar-traducoes"]').trigger('click')
    await flushPromises()
    expect(api.completar_traducoes).toHaveBeenCalledWith('p1')
    expect(fila.aplicar).toHaveBeenCalledWith({ id: 'j1', referencia: 'traducao:p1' })
  })

  it('com job ativo mostra "Completando as traduções…"', () => {
    fila.jobs = [{ id: 'j1', referencia: 'traducao:p1', status: 'executando' }]
    const w = montar_aviso()
    expect(w.text()).toContain('Completando as traduções…')
  })

  it('ao concluir o job, recarrega o projeto e emite concluido', async () => {
    const w = montar_aviso()
    fila.cb?.({ id: 'j1', referencia: 'traducao:p1', status: 'concluido' }, 'executando')
    await flushPromises()
    expect(recarregar).toHaveBeenCalled()
    expect(w.emitted('concluido')).toBeTruthy()
  })
})
