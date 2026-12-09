// endurecer-app · 5.1 · Entrada da API para o utilityProcess (D9, D10).
// Porta do pai falsa: grava o que a API envia e permite simular mensagens do main.
import { describe, expect, it, vi } from 'vitest'
import { executar_entrada, type PortaPai } from '../../electron/api/entrada_api'

function porta_falsa() {
  const enviadas: unknown[] = []
  let ouvinte: ((e: { data: unknown }) => void) | null = null
  const porta: PortaPai = {
    postMessage: (m: unknown) => {
      enviadas.push(m)
    },
    on: (_evento: 'message', f: (e: { data: unknown }) => void) => {
      ouvinte = f
    },
  }
  const receber = (data: unknown) => ouvinte?.({ data })
  return { porta, enviadas, receber }
}

describe('executar_entrada', () => {
  it('envia pronta quando a API sobe', async () => {
    const { porta, enviadas } = porta_falsa()
    await executar_entrada(porta, async () => ({ parar: async () => {} }), { sair: vi.fn() })
    expect(enviadas).toEqual([{ tipo: 'pronta' }])
  })

  it('envia erro com a mensagem quando iniciar rejeita', async () => {
    const { porta, enviadas } = porta_falsa()
    const sair = vi.fn()
    await executar_entrada(porta, () => Promise.reject(new Error('Porta 8787 em uso.')), { sair })
    expect(enviadas).toEqual([{ tipo: 'erro', mensagem: 'Porta 8787 em uso.' }])
  })

  it('em parar chama parar() e depois a saída injetada com 0', async () => {
    const { porta, receber } = porta_falsa()
    const ordem: string[] = []
    const parar = vi.fn(async () => {
      ordem.push('parar')
    })
    const sair = vi.fn((codigo: number) => {
      ordem.push(`sair:${codigo}`)
    })
    await executar_entrada(porta, async () => ({ parar }), { sair })
    receber({ tipo: 'parar' })
    await vi.waitFor(() => expect(sair).toHaveBeenCalled())
    expect(parar).toHaveBeenCalledTimes(1)
    expect(ordem).toEqual(['parar', 'sair:0'])
  })

  it('ignora mensagens desconhecidas', async () => {
    const { porta, receber } = porta_falsa()
    const parar = vi.fn(async () => {})
    const sair = vi.fn()
    await executar_entrada(porta, async () => ({ parar }), { sair })
    receber({ tipo: 'outra' })
    receber(null)
    await new Promise((r) => setTimeout(r, 10))
    expect(parar).not.toHaveBeenCalled()
    expect(sair).not.toHaveBeenCalled()
  })
})
