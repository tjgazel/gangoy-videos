// pacote-publicacao · 3.4 (D6) · O pacote nos prompts do bloco, a trava sem pacote aprovado e a assinatura do roteiro.
import { afterEach, describe, expect, it } from 'vitest'
import { assinatura_do_pacote } from '../../../backend/roteiro/pacote_do_roteiro'
import { gerar_cenas_bloco, gerar_plano } from '../../../backend/roteiro/enredo'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import { banco_temporario, chat_fake_fases, episodios_fake, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { aprovar_pacote_de_teste, rascunho_de_pacote_de_teste } from '../../apoio/pacote_aprovado'

let tmp: BancoTemporario
let aberto = false
afterEach(() => { if (aberto) tmp.fechar(); aberto = false })

const texto = (p: PedidoChatOllama): string => p.messages.map((m) => m.content).join('\n')

async function preparar(): Promise<{ id: string; fake: ReturnType<typeof chat_fake_fases> }> {
  tmp = banco_temporario()
  aberto = true
  const id = projeto_de_teste(tmp.banco, 5)
  const fake = chat_fake_fases({ episodios: episodios_fake(1, 2) })
  await gerar_plano(tmp.banco, id, { chat: fake.chat })
  return { id, fake }
}

describe('cenas com o pacote (3.4)', () => {
  it('assinatura_do_pacote é estável e muda com título ou promessa', () => {
    const a = assinatura_do_pacote('T', 'P')
    expect(a).toBe(assinatura_do_pacote('T', 'P'))
    expect(a).not.toBe(assinatura_do_pacote('T2', 'P'))
    expect(a).not.toBe(assinatura_do_pacote('T', 'P2'))
    expect(a).not.toBe(assinatura_do_pacote('TP', ''))
  })

  it('o prompt do bloco traz o pacote depois do formato, com o pedido da posição', async () => {
    const { id, fake } = await preparar()
    aprovar_pacote_de_teste(tmp.banco, id, 1, { titulo: 'TITULO-X', promessa: 'PROMESSA-Y' })
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, { chat: fake.chat })
    await gerar_cenas_bloco(tmp.banco, id, 1, 2, { chat: fake.chat })
    const b1 = texto(fake.pedidos[1])
    const b2 = texto(fake.pedidos[2])
    expect(b1).toContain('Pacote do episódio:')
    expect(b1).toContain('TITULO-X')
    expect(b1).toContain('PROMESSA-Y')
    expect(b1.indexOf('Pacote do episódio:')).toBeGreaterThan(b1.indexOf('Formato da série'))
    expect(b1).toMatch(/apresente a promessa até \d+ s/)
    expect(b2).toContain('entregue o que foi prometido')
  })

  it('pacote em rascunho ou ausente: erro em pt-BR, sem chamar o Ollama e sem cenas', async () => {
    const { id, fake } = await preparar()
    const antes = fake.pedidos.length
    await expect(gerar_cenas_bloco(tmp.banco, id, 1, 1, { chat: fake.chat })).rejects.toThrow(/pacote/i)
    rascunho_de_pacote_de_teste(tmp.banco, id, 1)
    await expect(gerar_cenas_bloco(tmp.banco, id, 1, 1, { chat: fake.chat })).rejects.toThrow(/pacote/i)
    expect(fake.pedidos.length).toBe(antes)
    expect((tmp.banco.prepare('SELECT COUNT(*) AS n FROM cenas WHERE projeto_id = ?').get(id) as { n: number }).n).toBe(0)
  })

  it('gravar o bloco 1 grava a assinatura do roteiro; o bloco 2 não a muda', async () => {
    const { id, fake } = await preparar()
    aprovar_pacote_de_teste(tmp.banco, id, 1, { titulo: 'T', promessa: 'P' })
    const ler = (): string | null => (tmp.banco.prepare('SELECT assinatura_roteiro AS a FROM pacotes WHERE projeto_id = ? AND numero = 1').get(id) as { a: string | null }).a
    expect(ler()).toBeNull()
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, { chat: fake.chat })
    expect(ler()).toBe(assinatura_do_pacote('T', 'P'))
    tmp.banco.prepare('UPDATE pacotes SET promessa = ? WHERE projeto_id = ? AND numero = 1').run('P2', id)
    await gerar_cenas_bloco(tmp.banco, id, 1, 2, { chat: fake.chat })
    expect(ler()).toBe(assinatura_do_pacote('T', 'P'))
  })
})
