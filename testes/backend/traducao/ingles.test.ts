import { describe, expect, it } from 'vitest'
import { garantir_ingles, parece_portugues, traduzir } from '../../../backend/traducao/ingles'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import type { FuncaoChatOllama } from '../../../backend/roteiro/enredo'

function chat_fake(respostas: string[]) {
  const pedidos: unknown[] = []
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido)
    const texto = respostas[Math.min(pedidos.length - 1, respostas.length - 1)]
    return { message: { content: JSON.stringify({ ok: true, texto }) } }
  }
  return { chat, pedidos }
}

describe('parece_portugues', () => {
  it('ignora nomes próprios', () => {
    expect(parece_portugues('João, young man with short black hair, blue jacket', ['João'])).toBe(false)
  })
  it('detecta português', () => {
    expect(parece_portugues('menina com cabelo ruivo e casaco verde')).toBe(true)
  })
  it('inglês e vazio são falsos', () => {
    expect(parece_portugues('red hair, green coat')).toBe(false)
    expect(parece_portugues('')).toBe(false)
  })
})

describe('garantir_ingles', () => {
  it('inglês não chama o chat', async () => {
    const { chat, pedidos } = chat_fake(['x'])
    expect(await garantir_ingles(chat, 'm', 'red hair, green coat')).toBe('red hair, green coat')
    expect(pedidos).toHaveLength(0)
  })
  it('traduz português e envia o texto original no prompt', async () => {
    const { chat, pedidos } = chat_fake(['girl with red hair'])
    const original = 'menina com cabelo ruivo e casaco verde'
    expect(await garantir_ingles(chat, 'm', original)).toBe('girl with red hair')
    expect(pedidos).toHaveLength(1)
    expect(JSON.stringify(pedidos[0])).toContain(original)
  })
  it('falha após 2 tentativas ainda em português', async () => {
    const { chat, pedidos } = chat_fake(['menina com cabelo ruivo'])
    await expect(garantir_ingles(chat, 'm', 'menina com cabelo ruivo e casaco verde')).rejects.toBeInstanceOf(
      ErroOperacional,
    )
    expect(pedidos).toHaveLength(2)
  })
})

describe('traduzir', () => {
  it('en_pt devolve o texto do fake', async () => {
    const { chat, pedidos } = chat_fake(['menina de cabelo ruivo'])
    expect(await traduzir(chat, 'm', 'girl with red hair', 'en_pt')).toBe('menina de cabelo ruivo')
    expect(JSON.stringify(pedidos[0])).toContain('girl with red hair')
  })
  it('pt_en que continua em português falha', async () => {
    const { chat } = chat_fake(['menina com cabelo ruivo'])
    await expect(traduzir(chat, 'm', 'menina com cabelo ruivo', 'pt_en')).rejects.toBeInstanceOf(ErroOperacional)
  })
})
