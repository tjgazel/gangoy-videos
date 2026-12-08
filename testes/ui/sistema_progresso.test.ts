// executor-jobs · 4.3 · O progresso de instalação de ferramentas vem pela conexão única da fila.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { montar } from './montar'
import { EventSourceFalso } from '../apoio/event_source_falso'

const api = vi.hoisted(() => ({
  obter_ferramentas: vi.fn(),
  acao_ferramenta: vi.fn(),
}))
vi.mock('../../frontend/src/api', () => ({ ...api }))

const fila = vi.hoisted(() => ({
  desinscrever: vi.fn(),
  assinantes: [] as Array<(quadro: unknown) => void>,
  tipos: [] as string[],
}))
vi.mock('../../frontend/src/stores/fila', () => ({
  useFilaStore: () => ({
    ouvir: (tipo: string, fn: (quadro: unknown) => void) => {
      fila.tipos.push(tipo)
      fila.assinantes.push(fn)
      return fila.desinscrever
    },
  }),
}))

import Painel from '../../frontend/src/componentes/sistema/painel_ferramentas.vue'

const ferramenta = {
  nome: 'comfyui',
  rotulo: 'ComfyUI',
  estado: 'ausente',
  mensagem: 'Não instalado.',
  versao: null,
  torch_cuda: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  fila.assinantes.length = 0
  fila.tipos.length = 0
  EventSourceFalso.reiniciar()
  vi.stubGlobal('EventSource', EventSourceFalso)
  api.obter_ferramentas.mockResolvedValue({ ferramentas: [ferramenta] })
})

describe('painel de ferramentas · progresso pela fila', () => {
  it("instalar assina fila.ouvir('ferramenta_progresso') e desinscreve ao terminar, sem EventSource novo", async () => {
    let terminar: (v: unknown) => void = () => {}
    api.acao_ferramenta.mockReturnValue(new Promise((r) => (terminar = r)))
    const wrapper = montar(Painel)
    await flushPromises()

    await wrapper.get('[data-testid="acao-instalar"]').trigger('click')
    expect(fila.tipos).toEqual(['ferramenta_progresso'])

    fila.assinantes[0]({ nome: 'comfyui', fase: 'baixando', bytes: 1048576, total: 2097152 })
    await flushPromises()
    expect(wrapper.get('[data-testid="rotulo-progresso"]').text()).toContain('1,0 MB de 2,0 MB')

    expect(fila.desinscrever).not.toHaveBeenCalled()
    terminar({ ferramenta: { ...ferramenta, estado: 'ok' }, gravacao: { estado: 'ok', mensagem: 'ok' } })
    await flushPromises()
    expect(fila.desinscrever).toHaveBeenCalledTimes(1)
    expect(EventSourceFalso.instancias).toHaveLength(0)
  })
})
