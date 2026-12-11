// roteiro-e-objetos · 1.4 · Objetos e cenário na resposta do bloco (spec enredo-cenas,
// "Personagens novos e presentes na fase 2"). Banco temporário e Ollama fake.
import { afterEach, describe, expect, it } from 'vitest'
import { gerar_cenas_bloco, gerar_plano, listar_cenas } from '../../../backend/roteiro/enredo'
import { criar_personagem, listar_personagens } from '../../../backend/personagens/personagens'
import type { FuncaoChatOllama } from '../../../backend/roteiro/enredo'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import { banco_temporario, episodios_fake, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { aprovar_pacotes_de_teste } from '../../apoio/pacote_aprovado'

let tmp: BancoTemporario
afterEach(() => {
  tmp?.fechar()
  tmp = undefined as unknown as BancoTemporario
})

// 1ª chamada: plano; as seguintes: `bloco` (resposta crua da fase 2).
function chat_duas_fases(bloco: Record<string, unknown>) {
  const pedidos: PedidoChatOllama[] = []
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido)
    const corpo = pedidos.length === 1
      ? { ok: true, enredo: 'Enredo.', personagens: [], episodios: episodios_fake(1) }
      : bloco
    return { message: { role: 'assistant', content: JSON.stringify(corpo) } }
  }
  return { chat, pedidos }
}

const cena = (extra: Record<string, unknown>) => ({
  ordem: 1, descricao: 'C1', texto_fala: 'Oi.', falante: 'narrador', prompt_visual: 'a quiet scene', duracao_s: 5, ...extra,
})
const cenario_gravado = (id: string) =>
  (tmp.banco.prepare('SELECT cenario FROM cenas WHERE projeto_id = ? ORDER BY ordem').all(id) as Array<{ cenario: string | null }>)
    .map((l) => l.cenario)

async function rodar(bloco: Record<string, unknown>, preparar?: (id: string) => void) {
  tmp = banco_temporario()
  const id = projeto_de_teste(tmp.banco)
  criar_personagem(tmp.banco, id, { nome: 'Léo', descricao_visual: 'menino de boné' })
  preparar?.(id)
  const fake = chat_duas_fases(bloco)
  const deps = { chat: fake.chat }
  await gerar_plano(tmp.banco, id, deps)
  aprovar_pacotes_de_teste(tmp.banco, id)
  await gerar_cenas_bloco(tmp.banco, id, 1, 1, deps)
  return { id, pedidos: fake.pedidos }
}

describe('enredo_bloco_objetos', () => {
  it('Objeto e cenário na cena', async () => {
    const { id } = await rodar({
      ok: true,
      objetos: [{ nome: 'Ovo', descricao_visual: 'ovo verde', descricao_visual_en: 'green egg' }],
      cenas: [cena({ presentes: ['Léo', 'Ovo'], cenario: 'Praia' })],
    })
    const ovo = listar_personagens(tmp.banco, id).find((p) => p.nome === 'Ovo')!
    expect(ovo.tipo).toBe('objeto')
    expect(ovo.descricao_visual_en).toBe('green egg')
    expect(listar_personagens(tmp.banco, id).some((p) => p.nome === 'Praia')).toBe(false)
    expect(listar_cenas(tmp.banco, id)[0].presentes).toEqual(['Léo', 'Ovo'])
    expect(cenario_gravado(id)).toEqual([null])
  })

  it('Cenário existente é gravado e o prompt lista as fichas', async () => {
    const { id, pedidos } = await rodar(
      { ok: true, cenas: [cena({ presentes: ['Léo'], cenario: 'cabana do léo' })] },
      (id) => {
        criar_personagem(tmp.banco, id, { nome: 'Cabana do Léo', descricao_visual: 'cabana de madeira', tipo: 'cenario' })
        criar_personagem(tmp.banco, id, { nome: 'Ovo', descricao_visual: 'ovo verde', tipo: 'objeto' })
      },
    )
    expect(cenario_gravado(id)).toEqual(['Cabana do Léo'])
    const prompt = pedidos[1].messages.map((m) => m.content).join('\n')
    expect(prompt).toContain('Cabana do Léo — cabana de madeira')
    expect(prompt).toContain('Ovo — ovo verde')
    expect(prompt).toMatch(/"cenario"/)
  })

  // Modelos locais escrevem os nomes sem acento: a cena grava o nome da ficha, sem criar duplicata.
  it('Nomes sem acento casam com as fichas', async () => {
    const { id } = await rodar(
      { ok: true, personagens: [{ nome: 'Leo', descricao_visual: 'menino', descricao_visual_en: 'boy', genero: 'masculino' }],
        cenas: [cena({ presentes: ['Leo', 'ovo'], cenario: 'cabana do leo' })] },
      (id) => {
        criar_personagem(tmp.banco, id, { nome: 'Cabana do Léo', descricao_visual: 'cabana de madeira', tipo: 'cenario' })
        criar_personagem(tmp.banco, id, { nome: 'Ovo', descricao_visual: 'ovo verde', tipo: 'objeto' })
      },
    )
    expect(listar_cenas(tmp.banco, id)[0].presentes).toEqual(['Léo', 'Ovo'])
    expect(cenario_gravado(id)).toEqual(['Cabana do Léo'])
    expect(listar_personagens(tmp.banco, id).filter((p) => p.nome === 'Leo')).toHaveLength(0)
  })

  it('Cenário só vale se a ficha for do tipo cenário', async () => {
    const { id } = await rodar(
      { ok: true, cenas: [cena({ presentes: ['Léo'], cenario: 'Ovo' })] },
      (id) => criar_personagem(tmp.banco, id, { nome: 'Ovo', descricao_visual: 'ovo verde', tipo: 'objeto' }),
    )
    expect(cenario_gravado(id)).toEqual([null])
  })

  it('Limite de 4 personagens e 2 objetos nos presentes', async () => {
    const { id } = await rodar(
      {
        ok: true,
        cenas: [cena({ presentes: ['O1', 'A', 'B', 'O2', 'C', 'D', 'E', 'O3'] })],
      },
      (id) => {
        for (const nome of ['A', 'B', 'C', 'D', 'E']) criar_personagem(tmp.banco, id, { nome, descricao_visual: 'x' })
        for (const nome of ['O1', 'O2', 'O3']) criar_personagem(tmp.banco, id, { nome, descricao_visual: 'y', tipo: 'objeto' })
      },
    )
    expect(listar_cenas(tmp.banco, id)[0].presentes).toEqual(['O1', 'A', 'B', 'O2', 'C', 'D'])
  })
})
