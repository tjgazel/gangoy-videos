// F0 · T-12 · Serviço Ollama local (C-12): lista os modelos instalados,
// sonda a versão do serviço e constrói pedidos de chat carregando a
// política de `keep_alive` por request (decisão D-6):
//  - job na MESMA GPU de um contexto ativo → `keep_alive: 0` (o modelo é
//    liberado ao fim da resposta, devolvendo a VRAM ao job);
//  - sem conflito de GPU → padrão de 300 s (~5 min), sem forçar zero.
// `keep_alive` é por request, nunca variável de ambiente. O serviço Ollama
// é detectado, jamais instalado (D-6) — a instalação fica no painel (T-11).
// As funções aceitam `url_base` para injeção (testes usam servidor fake).
import { config_padrao } from '../nucleo/config'

export const URL_OLLAMA_PADRAO = config_padrao().url_ollama
export const KEEP_ALIVE_PADRAO_SEGUNDOS = 300

export interface ModeloOllama {
  nome: string
  // `size` do /api/tags em bytes; ausente em algumas respostas → null.
  tamanho_bytes: number | null
}

export interface MensagemChat {
  role: 'system' | 'user' | 'assistant'
  content: string
  // estudar-referencias · D5 · Imagens em base64 puro (sem prefixo `data:`), para modelos com visão.
  images?: string[]
}

export interface PedidoChatOllama {
  model: string
  messages: MensagemChat[]
  // F0 pede resposta completa (sem stream): a montagem do fluxo de tokens é de F3+.
  stream: false
  keep_alive: number
  // projetos-e-cast · verificação na tela: modelos com raciocínio (ex.: qwen3.5) gastavam milhares de
  // tokens pensando antes do JSON e estouravam o tempo limite. O enredo não precisa disso.
  think?: false
  // Saída estruturada do Ollama: garante JSON válido na resposta (usada pelo enredo).
  format?: 'json'
  // episodios-e-documento · D7 · Opções do modelo; só `num_ctx` por enquanto.
  options?: { num_ctx: number }
}

// Chamada defensiva: tempo limite curto e resposta null em qualquer falha
// (serviço parado, resposta malformada) — o caller decide como avisar.
async function ler_json(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) })
    if (!res.ok) return null
    const corpo: unknown = await res.json()
    return corpo && typeof corpo === 'object' ? corpo : null
  } catch {
    return null
  }
}

// GET /api/tags → modelos instalados (nomes + tamanho quando presente).
export async function listar_modelos(url_base = URL_OLLAMA_PADRAO): Promise<ModeloOllama[]> {
  const corpo = await ler_json(`${url_base}/api/tags`)
  const modelos_bruto = (corpo as { models?: unknown })?.models
  if (!Array.isArray(modelos_bruto)) return []
  return modelos_bruto
    .filter(
      (m): m is { name: string; size?: number } =>
        !!m && typeof m === 'object' && typeof (m as { name?: unknown }).name === 'string',
    )
    .map((m) => ({ nome: m.name, tamanho_bytes: typeof m.size === 'number' ? m.size : null }))
}

// GET /api/version → versão do serviço (null quando não responde).
export async function obter_versao(url_base = URL_OLLAMA_PADRAO): Promise<string | null> {
  const corpo = await ler_json(`${url_base}/api/version`)
  const versao = (corpo as { version?: unknown })?.version
  return typeof versao === 'string' ? versao : null
}

// estudar-referencias · D5 · POST /api/show → `capabilities` do modelo (ex.: completion, vision).
// Qualquer falha (serviço parado, modelo inexistente, resposta sem o campo) → [].
export async function capacidades_modelo(nome: string, url_base = URL_OLLAMA_PADRAO): Promise<string[]> {
  try {
    const res = await fetch(`${url_base}/api/show`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: nome }),
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) return []
    const caps: unknown = ((await res.json()) as { capabilities?: unknown })?.capabilities
    return Array.isArray(caps) ? caps.filter((c): c is string => typeof c === 'string') : []
  } catch {
    return []
  }
}

// estudar-referencias · D5 · Modelo de visão: o configurado, se tiver `vision`; senão o primeiro
// instalado com `vision`; nenhum → null (quem chama avisa com MSG_SEM_MODELO_VISAO).
export async function escolher_modelo_visao(
  configurado: string | null,
  url_base = URL_OLLAMA_PADRAO,
): Promise<string | null> {
  if (configurado && (await capacidades_modelo(configurado, url_base)).includes('vision')) return configurado
  for (const m of await listar_modelos(url_base)) {
    if ((await capacidades_modelo(m.nome, url_base)).includes('vision')) return m.nome
  }
  return null
}

// Política D-6 por request: só zera a retenção quando o job disputa a
// MESMA GPU de um contexto já ativo; em qualquer outro cenário, 300 s.
export function keep_alive_para(job_gpu: string | null, contexto_gpu: string | null): number {
  if (job_gpu && job_gpu === contexto_gpu) return 0
  return KEEP_ALIVE_PADRAO_SEGUNDOS
}

// F1 · T-4 · POST /api/chat — devolve a resposta bruta do Ollama (unknown,
// para o módulo enredo extrair `message.content` e validar o JSON).
// DT-6: `url_base` injetável — testes usam servidor fake (default: Ollama local 11434).
// O enredo roda como job cancelável; 5 min cobre modelos grandes carregando do disco.
export const TEMPO_LIMITE_CHAT_MS = 5 * 60 * 1000

export async function chat_ollama(
  pedido: PedidoChatOllama,
  url_base: string = URL_OLLAMA_PADRAO,
  // projetos-e-cast · D-7 · Cancelar o job do enredo aborta o fetch (somado ao timeout).
  signal?: AbortSignal,
): Promise<unknown> {
  const tempo = AbortSignal.timeout(TEMPO_LIMITE_CHAT_MS)
  const sinal = signal ? AbortSignal.any([tempo, signal]) : tempo
  const enviar = (corpo: PedidoChatOllama): Promise<Response> =>
    fetch(`${url_base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      signal: sinal,
    })
  let res = await enviar(pedido)
  // Modelo sem suporte a `think`: o Ollama responde 400 "does not support thinking"; repete sem o campo.
  if (!res.ok && 'think' in pedido) {
    const texto = await res.text()
    if (/does not support thinking/i.test(texto)) {
      const { think: _sem_think, ...sem_think } = pedido
      res = await enviar(sem_think)
    } else {
      throw new Error(`Ollama respondeu HTTP ${res.status} em /api/chat.`)
    }
  }
  if (!res.ok) {
    throw new Error(`Ollama respondeu HTTP ${res.status} em /api/chat.`)
  }
  return res.json()
}

// episodios-e-documento · D7 · Tamanho da janela de contexto por chamada: reserva da resposta +
// caracteres/3, arredondado para cima ao múltiplo de 1024, com teto de 32768. A reserva é o limite
// de saída do modelo (8.192): com 4.096, a resposta de um lote grande era cortada no meio do JSON.
export const NUM_CTX_TETO = 32768
export const RESERVA_RESPOSTA_TOKENS = 8192

export function calcular_num_ctx(caracteres: number): number {
  const necessario = RESERVA_RESPOSTA_TOKENS + caracteres / 3
  const arredondado = Math.ceil(necessario / 1024) * 1024
  return Math.min(NUM_CTX_TETO, arredondado)
}

// Monta o body do /api/chat com a política de retenção já aplicada.
// `num_ctx` (opcional) só entra no pedido quando informado (`options.num_ctx`).
export function construir_pedido_chat(
  modelo: string,
  mensagens: MensagemChat[],
  opcoes: {
    job_gpu?: string | null
    contexto_gpu?: string | null
    formato_json?: boolean
    num_ctx?: number
  } = {},
): PedidoChatOllama {
  return {
    model: modelo,
    messages: mensagens.map((m) => ({ ...m, ...(m.images ? { images: [...m.images] } : {}) })),
    stream: false,
    keep_alive: keep_alive_para(opcoes.job_gpu ?? null, opcoes.contexto_gpu ?? null),
    think: false,
    ...(opcoes.formato_json ? { format: 'json' as const } : {}),
    ...(opcoes.num_ctx !== undefined ? { options: { num_ctx: opcoes.num_ctx } } : {}),
  }
}
