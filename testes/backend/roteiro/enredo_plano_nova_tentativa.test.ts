// Plano (fase 1) com uma nova tentativa quando a validação falha, e "Narrador" fora do elenco.
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_plano } from '../../../backend/roteiro/enredo'
import { listar_personagens } from '../../../backend/personagens/personagens'
import type { FuncaoChatOllama } from '../../../backend/roteiro/enredo'
import { banco_temporario, episodios_fake, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'

let tmp: BancoTemporario
afterEach(() => tmp?.fechar())

const episodios = () => episodios_fake(1, 2).map((e) => ({ ...e, momentos: ['Primeiro.', 'Segundo.'] }))
const corpo = (personagens: unknown[]) => ({ ok: true, enredo: 'Enredo.', personagens, episodios: episodios() })

function chat_sequencia(respostas: unknown[]) {
  const pedidos: Array<{ messages: Array<{ content: string }> }> = []
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido as never)
    const r = respostas[Math.min(pedidos.length - 1, respostas.length - 1)]
    return { message: { role: 'assistant', content: JSON.stringify(r) } }
  }
  return { chat, pedidos }
}

const ruim = { name: 'X', descricao_visual: 'ruivo', genero: null }
const bom = { nome: 'Léo', descricao_visual: 'menino ruivo', genero: 'masculino' }

describe('plano: nova tentativa', () => {
  it('1ª inválida e 2ª válida: grava o plano e o 2º pedido traz o erro', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const fake = chat_sequencia([corpo([ruim]), corpo([bom])])
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    expect(fake.pedidos).toHaveLength(2)
    expect(fake.pedidos[1].messages[0].content).toContain('personagens.0.nome')
    expect(listar_personagens(tmp.banco, id).some((p) => p.nome === 'Léo')).toBe(true)
  })

  it('duas inválidas: lança o erro de validação', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const fake = chat_sequencia([corpo([ruim])])
    await expect(gerar_plano(tmp.banco, id, { chat: fake.chat })).rejects.toThrow(/não passou na validação/)
    expect(fake.pedidos).toHaveLength(2)
  })
})

describe('plano: Narrador fora do elenco', () => {
  it.each(['Narrador', 'O Narrador', 'narradora', 'A Narradora'])('descarta "%s"', async (nome) => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const fake = chat_sequencia([corpo([{ ...bom, nome }, bom])])
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    const nomes = listar_personagens(tmp.banco, id).map((p) => p.nome)
    expect(nomes).toContain('Léo')
    expect(nomes.some((n) => /narrador/i.test(n))).toBe(false)
  })
})
