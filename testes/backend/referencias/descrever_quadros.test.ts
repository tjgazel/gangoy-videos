// estudar-referencias · D5 · Descrição visual dos quadros em lotes de 4 imagens + consolidação.
// O `chat` é injetado (mesma assinatura de `chat_ollama`): nada de Ollama de verdade aqui.
import { describe, expect, it } from 'vitest'
import {
  descrever_quadros,
  MSG_SEM_MODELO_VISAO,
  TAMANHO_LOTE_QUADROS,
} from '../../../backend/referencias/descrever_quadros'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import { ErroOperacional } from '../../../backend/nucleo/erros'

const ler_arquivo = async (caminho: string): Promise<Buffer> => Buffer.from(`img:${caminho}`)
const b64 = (caminho: string): string => Buffer.from(`img:${caminho}`).toString('base64')

const LOTE_OK = JSON.stringify({
  estilo_visual: 'cartoon 2D',
  personagem_recorrente: 'sim, um gato laranja',
  texto_na_tela: 'legendas amarelas grandes',
  paleta: 'cores saturadas',
  transicoes: 'cortes secos',
})
const CONSOLIDADO = JSON.stringify({
  estilo_visual: 'Cartoon 2D com traço grosso',
  personagem_fixo: true,
  texto_na_tela: 'Legendas amarelas no centro',
  paleta: 'Laranja e azul saturados',
  transicoes: 'Cortes secos e zoom',
})

const resposta = (conteudo: string): unknown => ({ message: { role: 'assistant', content: conteudo } })

function chat_falso(respostas_lote: (indice: number, tentativa: number) => string) {
  const pedidos: PedidoChatOllama[] = []
  const tentativas = new Map<string, number>()
  const chat = async (pedido: PedidoChatOllama): Promise<unknown> => {
    pedidos.push(pedido)
    const imagens = pedido.messages.flatMap((m) => m.images ?? [])
    if (imagens.length === 0) return resposta(CONSOLIDADO)
    const chave = imagens[0]
    const t = (tentativas.get(chave) ?? 0) + 1
    tentativas.set(chave, t)
    const indice = pedidos.filter((p) => p.messages.some((m) => m.images?.length)).length
    return resposta(respostas_lote(indice, t))
  }
  return { chat, pedidos }
}

const quadros = Array.from({ length: 10 }, (_, i) => `/q/${String(i + 1).padStart(2, '0')}.jpg`)

describe('estudar-referencias · D5 — descrever_quadros', () => {
  it('10 quadros → 3 lotes (4,4,2) com imagens em base64 + 1 consolidação só de texto', async () => {
    const { chat, pedidos } = chat_falso(() => LOTE_OK)
    const progresso: Array<[number, number]> = []
    const r = await descrever_quadros({
      quadros,
      modelo: 'qwen3.5:9b',
      chat,
      ler_arquivo,
      ao_progresso: (feitos, total) => progresso.push([feitos, total]),
    })
    expect(TAMANHO_LOTE_QUADROS).toBe(4)
    expect(pedidos).toHaveLength(4)
    const imgs = pedidos.map((p) => p.messages.flatMap((m) => m.images ?? []))
    expect(imgs.map((i) => i.length)).toEqual([4, 4, 2, 0])
    expect(imgs[0]).toEqual(quadros.slice(0, 4).map(b64))
    expect(imgs[2]).toEqual(quadros.slice(8).map(b64))
    for (const p of pedidos) {
      expect(p.model).toBe('qwen3.5:9b')
      expect(p.format).toBe('json')
      expect(p.think).toBe(false)
    }
    // A consolidação recebe as descrições dos lotes no texto.
    expect(pedidos[3].messages.map((m) => m.content).join('\n')).toContain('cartoon 2D')
    expect(r).toEqual({
      estilo_visual: 'Cartoon 2D com traço grosso',
      personagem_fixo: true,
      texto_na_tela: 'Legendas amarelas no centro',
      paleta: 'Laranja e azul saturados',
      transicoes: 'Cortes secos e zoom',
    })
    expect(progresso.at(-1)).toEqual([3, 3])
  })

  it('lote com resposta inválida tenta 1 vez de novo; falhando de novo, o lote é ignorado', async () => {
    // Lote 1: inválido e depois válido. Lote 2: inválido duas vezes (ignorado). Lote 3: válido.
    const { chat, pedidos } = chat_falso((indice) => (indice === 1 || indice === 3 || indice === 4 ? 'não é json' : LOTE_OK))
    const r = await descrever_quadros({ quadros, modelo: 'm', chat, ler_arquivo })
    const com_imagem = pedidos.filter((p) => p.messages.some((m) => m.images?.length))
    expect(com_imagem).toHaveLength(5) // 2 + 2 + 1
    expect(pedidos).toHaveLength(6)
    expect(r.estilo_visual).toBe('Cartoon 2D com traço grosso')
  })

  it('todos os lotes falhando → ErroOperacional em pt-BR, sem consolidação', async () => {
    const { chat, pedidos } = chat_falso(() => '{quebrado')
    const erro = await descrever_quadros({ quadros: quadros.slice(0, 5), modelo: 'm', chat, ler_arquivo }).catch(
      (e: unknown) => e,
    )
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).mensagem).toBe('O modelo de visão não conseguiu descrever os quadros.')
    expect(pedidos).toHaveLength(4) // 2 lotes × 2 tentativas
  })

  it('consolidação normaliza campos (ausente → texto vazio, lista → texto, personagem_fixo inválido → null)', async () => {
    const chat = async (pedido: PedidoChatOllama): Promise<unknown> =>
      pedido.messages.some((m) => m.images?.length)
        ? resposta(LOTE_OK)
        : resposta(JSON.stringify({ estilo_visual: 'Fotorrealista', personagem_fixo: 'talvez', paleta: ['Preto', 'Ciano'] }))
    const r = await descrever_quadros({ quadros: quadros.slice(0, 1), modelo: 'm', chat, ler_arquivo })
    expect(r).toEqual({ estilo_visual: 'Fotorrealista', personagem_fixo: null, texto_na_tela: '', paleta: 'Preto, Ciano', transicoes: '' })
  })

  it('exporta a mensagem para quando não há modelo com visão', () => {
    expect(MSG_SEM_MODELO_VISAO).toBe(
      'Nenhum modelo do Ollama com visão está instalado. Instale um (ex.: qwen3.5) ou escolha em Configurações.',
    )
  })
})
