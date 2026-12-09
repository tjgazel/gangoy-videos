// estudar-referencias · D5 · Descrição visual dos quadros de um vídeo de referência.
// Lotes de 4 imagens (base64) por pedido ao modelo de visão do Ollama, cada um devolvendo um JSON
// curto; depois um pedido só de texto consolida os lotes nos campos visuais de `FichaVideo.descritos`.
// Lote com resposta inválida: 1 nova tentativa; falhando de novo, o lote é ignorado. Todos falharam
// → ErroOperacional. O `chat` é injetado (assinatura de `chat_ollama`) para testar sem Ollama.
import { readFile } from 'node:fs/promises'
import { ErroOperacional } from '../nucleo/erros'
import { construir_pedido_chat, type MensagemChat, type PedidoChatOllama } from '../ollama/servico_ollama'

export const TAMANHO_LOTE_QUADROS = 4

export const MSG_SEM_MODELO_VISAO =
  'Nenhum modelo do Ollama com visão está instalado. Instale um (ex.: qwen3.5) ou escolha em Configurações.'

const MSG_FALHA_VISAO = 'O modelo de visão não conseguiu descrever os quadros.'
const SUGESTAO_FALHA_VISAO = 'Confira se o modelo escolhido tem visão (ex.: qwen3.5) e tente de novo.'

export interface DescricaoVisual {
  estilo_visual: string
  personagem_fixo: boolean | null
  texto_na_tela: string
  paleta: string
  transicoes: string
}

export type ChatOllama = (pedido: PedidoChatOllama, url_base?: string, signal?: AbortSignal) => Promise<unknown>

export interface OpcoesDescreverQuadros {
  quadros: string[] // caminhos dos JPEG
  modelo: string
  chat: ChatOllama
  ler_arquivo?: (caminho: string) => Promise<Buffer>
  signal?: AbortSignal
  ao_progresso?: (lotes_feitos: number, total_lotes: number) => void
}

const PROMPT_LOTE = `Você analisa quadros (frames) de um vídeo do YouTube para estudar o estilo visual.
Olhe as imagens juntas e responda SOMENTE com um objeto JSON, em português do Brasil, com os campos:
- "estilo_visual": um entre "cartoon 2D", "3D", "fotorrealista", "colagem de fotos reais", "motion graphics", "ilustração", "outro" (com um complemento curto);
- "personagem_recorrente": se aparece um mesmo personagem em vários quadros e como ele é (ou "não");
- "texto_na_tela": se há texto na tela, o que diz e como aparece (fonte, cor, posição), ou "nenhum";
- "paleta": as cores dominantes e o clima das cores;
- "transicoes": transições ou mudanças perceptíveis entre os quadros (cortes, zoom, fusões), ou "nenhuma perceptível".`

const PROMPT_CONSOLIDACAO = `Abaixo estão descrições, em JSON, de lotes de quadros do MESMO vídeo.
Consolide tudo numa descrição única do estilo visual do vídeo e responda SOMENTE com um objeto JSON,
em português do Brasil, com os campos:
- "estilo_visual" (texto): o estilo predominante (cartoon 2D, 3D, fotorrealista, colagem de fotos reais, motion graphics, ilustração ou outro) com um complemento curto;
- "personagem_fixo" (true, false ou null se não der para saber): se há um personagem recorrente;
- "texto_na_tela" (texto): o que aparece escrito na tela e como;
- "paleta" (texto): as cores dominantes;
- "transicoes" (texto): as transições perceptíveis.`

function conteudo_json(resposta: unknown): Record<string, unknown> | null {
  const conteudo: unknown = (resposta as { message?: { content?: unknown } })?.message?.content
  if (typeof conteudo !== 'string') return null
  try {
    const obj: unknown = JSON.parse(conteudo)
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? (obj as Record<string, unknown>) : null
  } catch {
    return null
  }
}

// Até 2 tentativas; erro de rede/HTTP conta como resposta inválida, mas o cancelamento propaga.
async function pedir_json(
  chat: ChatOllama,
  pedido: PedidoChatOllama,
  signal?: AbortSignal,
): Promise<Record<string, unknown> | null> {
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    signal?.throwIfAborted()
    try {
      const obj = conteudo_json(await chat(pedido, undefined, signal))
      if (obj) return obj
    } catch (erro) {
      if (signal?.aborted) throw erro
    }
  }
  return null
}

// Modelos às vezes devolvem lista (ex.: paleta como array de cores, visto no qwen3.5): junta com vírgula.
const texto = (v: unknown): string =>
  typeof v === 'string'
    ? v.trim()
    : Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).join(', ')
      : ''

export async function descrever_quadros(opcoes: OpcoesDescreverQuadros): Promise<DescricaoVisual> {
  const { quadros, modelo, chat, signal, ao_progresso } = opcoes
  const ler = opcoes.ler_arquivo ?? ((caminho: string) => readFile(caminho))
  const lotes: string[][] = []
  for (let i = 0; i < quadros.length; i += TAMANHO_LOTE_QUADROS) {
    lotes.push(quadros.slice(i, i + TAMANHO_LOTE_QUADROS))
  }

  const descricoes: Record<string, unknown>[] = []
  for (const [indice, lote] of lotes.entries()) {
    const images = await Promise.all(lote.map(async (c) => (await ler(c)).toString('base64')))
    const mensagens: MensagemChat[] = [{ role: 'user', content: PROMPT_LOTE, images }]
    const obj = await pedir_json(chat, construir_pedido_chat(modelo, mensagens, { formato_json: true }), signal)
    if (obj) descricoes.push(obj)
    ao_progresso?.(indice + 1, lotes.length)
  }
  if (descricoes.length === 0) throw new ErroOperacional(MSG_FALHA_VISAO, SUGESTAO_FALHA_VISAO)

  const lista = descricoes.map((d, i) => `Lote ${i + 1}: ${JSON.stringify(d)}`).join('\n')
  const mensagens: MensagemChat[] = [{ role: 'user', content: `${PROMPT_CONSOLIDACAO}\n\n${lista}` }]
  const final = await pedir_json(chat, construir_pedido_chat(modelo, mensagens, { formato_json: true }), signal)
  if (!final) throw new ErroOperacional(MSG_FALHA_VISAO, SUGESTAO_FALHA_VISAO)
  return {
    estilo_visual: texto(final.estilo_visual),
    personagem_fixo: typeof final.personagem_fixo === 'boolean' ? final.personagem_fixo : null,
    texto_na_tela: texto(final.texto_na_tela),
    paleta: texto(final.paleta),
    transicoes: texto(final.transicoes),
  }
}
