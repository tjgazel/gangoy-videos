// roteiro-e-objetos · 1.2 · Objetos e cenários no plano (spec enredo-cenas, "Elenco completo no plano"
// e "Contato com objetos e seres vivos"). Banco temporário e Ollama fake.
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_plano, montar_prompt_plano, REGRA_OBJETOS } from '../backend/modulos/enredo'
import { criar_personagem, listar_personagens } from '../backend/modulos/personagens'
import type { FuncaoChatOllama } from '../backend/modulos/enredo'
import { banco_temporario, episodios_fake, projeto_de_teste, type BancoTemporario } from './auxiliar_enredo'

const vozes_fake = async () => [
  { id: 'pf_dora', nome: 'Dora' },
  { id: 'pm_alex', nome: 'Alex' },
]

let tmp: BancoTemporario
afterEach(() => tmp?.fechar())

function chat_plano(extra: Record<string, unknown>) {
  const pedidos: Array<{ messages: Array<{ content: string }> }> = []
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido as never)
    const episodios = episodios_fake(1, 2).map((e) => ({ ...e, momentos: ['Primeiro.', 'Segundo.'] }))
    return { message: { role: 'assistant', content: JSON.stringify({ ok: true, enredo: 'Enredo.', personagens: [], episodios, ...extra }) } }
  }
  return { chat, pedidos }
}

const ovo = (descricao: string) => ({ nome: 'Ovo', descricao_visual: descricao, descricao_visual_en: `${descricao} (en)` })
const cabana = (descricao: string) => ({ nome: 'Cabana do Léo', descricao_visual: descricao, descricao_visual_en: `${descricao} (en)` })

describe('enredo_plano_objetos', () => {
  it('Objetos e cenários do plano', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const a = chat_plano({ objetos: [ovo('ovo verde grande')], cenarios: [cabana('cabana de madeira')] })
    await gerar_plano(tmp.banco, id, { chat: a.chat, listar_vozes: vozes_fake })

    const fichas = listar_personagens(tmp.banco, id)
    const o = fichas.find((p) => p.nome === 'Ovo')!
    const c = fichas.find((p) => p.nome === 'Cabana do Léo')!
    expect(o.tipo).toBe('objeto')
    expect(c.tipo).toBe('cenario')
    for (const f of [o, c]) {
      expect(f.genero).toBeNull()
      expect(f.voz).toBeNull()
      expect(f.origem).toBe('modelo')
    }
    expect(o.descricao_visual).toBe('ovo verde grande')
    expect(o.descricao_visual_en).toBe('ovo verde grande (en)')

    const b = chat_plano({ objetos: [ovo('outra descrição')], cenarios: [cabana('outra cabana')] })
    await gerar_plano(tmp.banco, id, { chat: b.chat, listar_vozes: vozes_fake })
    const depois = listar_personagens(tmp.banco, id)
    expect(depois.find((p) => p.nome === 'Ovo')!.descricao_visual).toBe('ovo verde grande')
    expect(depois.find((p) => p.nome === 'Cabana do Léo')!.descricao_visual).toBe('cabana de madeira')
    expect(depois.filter((p) => p.tipo !== 'personagem')).toHaveLength(2)
  })

  it('o prompt do plano traz REGRA_OBJETOS e pede objetos e cenários', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const fake = chat_plano({})
    await gerar_plano(tmp.banco, id, { chat: fake.chat, listar_vozes: vozes_fake })
    const prompt = fake.pedidos[0].messages[0].content
    expect(prompt).toContain(REGRA_OBJETOS)
    expect(prompt).toMatch(/"objetos"/)
    expect(prompt).toMatch(/"cenarios"/)
    expect(prompt).toMatch(/2 ou mais cenas/)
    expect(montar_prompt_plano({ titulo: 'T', descricao: 'D' }, [])).toContain(REGRA_OBJETOS)
  })

  it('objeto não entra no elenco do prompt nem recebe voz', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    criar_personagem(tmp.banco, id, { nome: 'Ovo antigo', descricao_visual: 'ovo azul', tipo: 'objeto' })
    const fake = chat_plano({
      personagens: [{ nome: 'Léo', descricao_visual: 'menino', descricao_visual_en: 'boy', genero: 'masculino' }],
      objetos: [ovo('ovo verde')],
    })
    await gerar_plano(tmp.banco, id, { chat: fake.chat, listar_vozes: vozes_fake })
    expect(fake.pedidos[0].messages[0].content).not.toMatch(/Personagens:.*Ovo antigo/)

    const fichas = listar_personagens(tmp.banco, id)
    expect(fichas.find((p) => p.nome === 'Léo')!.voz).not.toBeNull()
    expect(fichas.filter((p) => p.tipo === 'objeto').every((p) => p.voz === null)).toBe(true)

  })
})
