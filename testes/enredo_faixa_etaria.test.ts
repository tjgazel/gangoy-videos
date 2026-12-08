// vozes-por-idade · 1.5 · Faixa etária pedida ao modelo e gravada no elenco do enredo.
// Banco temporário real e Ollama fake de duas fases (nunca o Ollama real).
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_cenas_bloco, gerar_plano } from '../backend/modulos/enredo'
import { listar_personagens } from '../backend/modulos/personagens'
import type { FuncaoChatOllama } from '../backend/modulos/enredo'
import type { PedidoChatOllama } from '../backend/modulos/servico_ollama'
import { banco_temporario, episodios_fake, projeto_de_teste, type BancoTemporario } from './auxiliar_enredo'

const vozes_fake = async () => [
  { id: 'pm_alex', nome: 'Alex' },
  { id: 'pm_alex@tom+3', nome: 'Menino 12 anos' },
]

let tmp: BancoTemporario
afterEach(() => {
  tmp?.fechar()
  tmp = undefined as unknown as BancoTemporario
})

function chat_duas_fases(personagens_plano: unknown[]) {
  const pedidos: PedidoChatOllama[] = []
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido)
    const corpo = pedidos.length === 1
      ? { ok: true, enredo: 'Enredo.', personagens: personagens_plano, episodios: episodios_fake(1) }
      : { ok: true, cenas: [{ ordem: 1, descricao: 'C1', texto_fala: 'Oi.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5 }] }
    return { message: { role: 'assistant', content: JSON.stringify(corpo) } }
  }
  return { chat, pedidos }
}
const conteudo = (p: PedidoChatOllama) => p.messages.map((m) => m.content).join('\n')
const ficha = (nome: string, extra: Record<string, unknown>) =>
  ({ nome, descricao_visual: `${nome} visual`, genero: 'masculino', ...extra })

describe('enredo_faixa_etaria', () => {
  it('Faixa etária pedida e gravada', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const fake = chat_duas_fases([ficha('Léo', { faixa_etaria: 'crianca' })])
    const deps = { chat: fake.chat, listar_vozes: vozes_fake }
    await gerar_plano(tmp.banco, id, deps)
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
    expect(conteudo(fake.pedidos[0])).toContain('faixa_etaria')
    expect(conteudo(fake.pedidos[1])).toContain('faixa_etaria')
    expect(listar_personagens(tmp.banco, id).find((p) => p.nome === 'Léo')!.faixa_etaria).toBe('crianca')
  })

  it('Criança do enredo com voz infantil', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const fake = chat_duas_fases([ficha('Léo', { faixa_etaria: 'crianca' })])
    await gerar_plano(tmp.banco, id, { chat: fake.chat, listar_vozes: vozes_fake })
    expect(listar_personagens(tmp.banco, id).find((p) => p.nome === 'Léo')!.voz).toBe('pm_alex@tom+3')
  })

  it('Adulto do enredo continua com a voz adulta e faixa desconhecida vira nula', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const fake = chat_duas_fases([ficha('Rui', { faixa_etaria: 'adulto' }), ficha('Ivo', { faixa_etaria: 'jovem' })])
    await gerar_plano(tmp.banco, id, { chat: fake.chat, listar_vozes: vozes_fake })
    const todos = listar_personagens(tmp.banco, id)
    expect(todos.find((p) => p.nome === 'Rui')!.voz).toBe('pm_alex')
    expect(todos.find((p) => p.nome === 'Rui')!.faixa_etaria).toBe('adulto')
    expect(todos.find((p) => p.nome === 'Ivo')!.faixa_etaria).toBeNull()
  })
})
