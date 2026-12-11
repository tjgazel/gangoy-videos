// Elenco completo na fase 1 e `presentes`/`personagens` na fase 2 (cast só por adição).
// Banco temporário real e Ollama fake de duas fases (nunca o Ollama real).
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_cenas_bloco, gerar_plano, listar_cenas } from '../../../backend/roteiro/enredo'
import { criar_personagem, listar_personagens } from '../../../backend/personagens/personagens'
import type { FuncaoChatOllama } from '../../../backend/roteiro/enredo'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import { banco_temporario, episodios_fake, projeto_de_teste, semear_vozes, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { aprovar_pacotes_de_teste } from '../../apoio/pacote_aprovado'

let tmp: BancoTemporario
afterEach(() => {
  tmp?.fechar()
  tmp = undefined as unknown as BancoTemporario
})

// 1ª chamada: plano; as seguintes: `bloco` (resposta crua da fase 2).
function chat_duas_fases(personagens_plano: unknown[], bloco: Record<string, unknown>) {
  const pedidos: PedidoChatOllama[] = []
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido)
    const corpo = pedidos.length === 1
      ? { ok: true, enredo: 'Enredo.', personagens: personagens_plano, episodios: episodios_fake(1) }
      : bloco
    return { message: { role: 'assistant', content: JSON.stringify(corpo) } }
  }
  return { chat, pedidos }
}

const conteudo = (p: PedidoChatOllama) => p.messages.map((m) => m.content).join('\n')
const cena = (extra: Record<string, unknown>) => ({
  ordem: 1, descricao: 'C1', texto_fala: 'Oi.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5, ...extra,
})
const presentes_gravados = (id: string) =>
  (tmp.banco.prepare('SELECT presentes FROM cenas WHERE projeto_id = ? ORDER BY ordem').all(id) as Array<{ presentes: string | null }>)
    .map((l) => l.presentes)

describe('enredo_elenco', () => {
  it('Prompt pede o elenco inteiro', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    criar_personagem(tmp.banco, id, { nome: 'Bia', descricao_visual: 'menina de tranças' })
    const fake = chat_duas_fases(
      [{ nome: 'Bia', descricao_visual: 'outra coisa', genero: 'feminino' }],
      { ok: true, cenas: [cena({})] },
    )
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    expect(conteudo(fake.pedidos[0])).toMatch(/TODOS os personagens que falam ou aparecem/)
    expect(conteudo(fake.pedidos[0])).toMatch(/"descricao_visual".*"genero"/s)
    const bia = listar_personagens(tmp.banco, id).find((p) => p.nome === 'Bia')!
    expect(bia.descricao_visual).toBe('menina de tranças')
  })

  it('Falante inventado ganha ficha', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    criar_personagem(tmp.banco, id, { nome: 'Bia', descricao_visual: 'menina de tranças' })
    semear_vozes(tmp.banco, [{ id: 'pf_dora', genero: 'feminino' }, { id: 'pm_alex', genero: 'masculino' }])
    const fake = chat_duas_fases([], {
      ok: true,
      personagens: [{ nome: 'Rosa', descricao_visual: 'senhora de chapéu', genero: 'feminino' }],
      cenas: [cena({ falante: 'Rosa', presentes: ['rosa', 'Bia', 'Zé', 'Bia'] })],
    })
    const deps = { chat: fake.chat }
    await gerar_plano(tmp.banco, id, deps)
    aprovar_pacotes_de_teste(tmp.banco, id)
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
    expect(conteudo(fake.pedidos[1])).toMatch(/"presentes"/)
    const rosa = listar_personagens(tmp.banco, id).find((p) => p.nome === 'Rosa')!
    expect(rosa.descricao_visual).toBe('senhora de chapéu')
    expect(rosa.genero).toBe('feminino')
    expect(rosa.voz).toBe('voxcpm/pf_dora')
    expect(listar_personagens(tmp.banco, id).some((p) => p.nome === 'Zé')).toBe(false)
    expect(listar_cenas(tmp.banco, id)[0].presentes).toEqual(['Rosa', 'Bia'])
    expect(listar_cenas(tmp.banco, id)[0].variacao).toBe(0)
  })

  it('Mais de 4 presentes são truncados em 4 e o falante do cast entra', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    for (const nome of ['A', 'B', 'C', 'D', 'E']) criar_personagem(tmp.banco, id, { nome, descricao_visual: 'x' })
    const fake = chat_duas_fases([], {
      ok: true, cenas: [cena({ falante: 'E', presentes: ['A', 'B', 'C', 'D', 'E'] })],
    })
    const deps = { chat: fake.chat }
    await gerar_plano(tmp.banco, id, deps)
    aprovar_pacotes_de_teste(tmp.banco, id)
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
    expect(listar_cenas(tmp.banco, id)[0].presentes).toEqual(['A', 'B', 'C', 'D', 'E'])
  })

  it('Sem "presentes" a coluna fica NULL', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    criar_personagem(tmp.banco, id, { nome: 'Bia', descricao_visual: 'menina de tranças' })
    const fake = chat_duas_fases([], { ok: true, cenas: [cena({ falante: 'Bia' })] })
    const deps = { chat: fake.chat }
    await gerar_plano(tmp.banco, id, deps)
    aprovar_pacotes_de_teste(tmp.banco, id)
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
    expect(presentes_gravados(id)).toEqual([null])
    expect(listar_cenas(tmp.banco, id)[0].presentes).toBeNull()
  })

  it('JSON inválido em presentes é lido como null', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco)
    const fake = chat_duas_fases([], { ok: true, cenas: [cena({})] })
    const deps = { chat: fake.chat }
    await gerar_plano(tmp.banco, id, deps)
    aprovar_pacotes_de_teste(tmp.banco, id)
    await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
    tmp.banco.prepare("UPDATE cenas SET presentes = '{quebrado' WHERE projeto_id = ?").run(id)
    expect(listar_cenas(tmp.banco, id)[0].presentes).toBeNull()
  })

  it('Narrador fora do rodízio: personagem feminina recebe a outra voz feminina', async () => {
    tmp = banco_temporario()
    const id = projeto_de_teste(tmp.banco) // narrador voxcpm/padrao-narrador_f
    semear_vozes(tmp.banco, [
      { id: 'padrao-narrador_f', genero: 'feminino', faixa_etaria: 'adulto' },
      { id: 'padrao-adulto_f1', genero: 'feminino', faixa_etaria: 'adulto' },
    ])
    const fake = chat_duas_fases(
      [{ nome: 'Bia', descricao_visual: 'menina', genero: 'feminino' }],
      { ok: true, cenas: [cena({})] },
    )
    await gerar_plano(tmp.banco, id, { chat: fake.chat })
    aprovar_pacotes_de_teste(tmp.banco, id)
    const bia = listar_personagens(tmp.banco, id).find((p) => p.nome === 'Bia')!
    expect(bia.voz).toBe('voxcpm/padrao-adulto_f1')
  })
})
