// Prompts da cena e fichas nos dois idiomas: tradução antes de gravar e pares gravados na cena.
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_enredo, listar_cenas, type FuncaoChatOllama } from '../backend/modulos/enredo'
import { listar_personagens } from '../backend/modulos/personagens'
import { banco_temporario, chat_fake, projeto_de_teste, type BancoTemporario } from './auxiliar_enredo'

const sem_vozes = async () => []

let tmp: BancoTemporario
afterEach(() => tmp?.fechar())

// Delega ao fake de enredo, exceto no pedido de tradução, que responde `traducao`.
function com_traducao(base: FuncaoChatOllama, traducao: string, pedidos: string[]): FuncaoChatOllama {
  return async (pedido, signal) => {
    const texto = pedido.messages.map((m) => m.content).join('\n')
    if (texto.includes('Traduza fielmente')) {
      pedidos.push(texto)
      return { message: { role: 'assistant', content: JSON.stringify({ ok: true, texto: traducao }) } }
    }
    return base(pedido, signal)
  }
}

describe('enredo bilíngue', () => {
  it('Inglês em português é traduzido antes de gravar', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const base = chat_fake(
      [{ falante: 'Rosa' }],
      [{ nome: 'Rosa', descricao_visual: 'menina com cabelo ruivo', descricao_visual_en: 'menina com cabelo ruivo', genero: 'feminino' }],
    )
    const pedidos: string[] = []
    await gerar_enredo(tmp.banco, id, com_traducao(base, 'girl with red hair', pedidos), sem_vozes)
    const rosa = listar_personagens(tmp.banco, id).find((p) => p.nome === 'Rosa')!
    expect(rosa.descricao_visual_en).toBe('girl with red hair')
    expect(rosa.descricao_visual).toBe('menina com cabelo ruivo')
    expect(pedidos).toHaveLength(1)
  })

  it('Pares gravados na cena', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const chat = chat_fake([{
      prompt_visual: 'girl on a beach, wide shot',
      prompt_visual_pt: 'menina na praia, plano aberto',
      prompt_movimento: 'waves roll in, slow pan',
      prompt_movimento_pt: 'ondas chegando, giro lento',
    }])
    await gerar_enredo(tmp.banco, id, chat, sem_vozes)
    const [cena] = listar_cenas(tmp.banco, id)
    expect(cena.prompt_visual).toBe('girl on a beach, wide shot')
    expect(cena.prompt_visual_pt).toBe('menina na praia, plano aberto')
    expect(cena.prompt_movimento).toBe('waves roll in, slow pan')
    expect(cena.prompt_movimento_pt).toBe('ondas chegando, giro lento')
    expect(cena.traducao_desatualizada).toEqual({ visual: false, movimento: false })
  })
})
