// executor-jobs · 1.2 · BarramentoEventos: assinantes por instância.
import { describe, expect, it } from 'vitest'
import { criar_barramento } from '../../../backend/nucleo/barramento_eventos'

describe('BarramentoEventos', () => {
  it('emitir chega aos assinantes; desinscrever para; assinante que lança não afeta os demais', () => {
    const b = criar_barramento()
    const recebidos: Array<[string, unknown]> = []
    b.assinar(() => {
      throw new Error('conexão morta')
    })
    const parar = b.assinar((tipo, dados) => recebidos.push([tipo, dados]))
    b.emitir('x', { a: 1 })
    expect(recebidos).toEqual([['x', { a: 1 }]])
    parar()
    b.emitir('y', 2)
    expect(recebidos).toHaveLength(1)
  })

  it('dois barramentos não compartilham assinantes', () => {
    const b1 = criar_barramento()
    const b2 = criar_barramento()
    const r2: string[] = []
    b2.assinar((tipo) => r2.push(tipo))
    b1.emitir('so_no_1', {})
    expect(r2).toEqual([])
  })
})
