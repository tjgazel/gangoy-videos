// voz-provedores · 1.3 · Adaptador ElevenLabs (spec voz-tts — 'Síntese pelo provedor
// ElevenLabs'; design D2, D3 e D8). O cliente HTTP é injetável (testes sem rede); a chave
// vem do ambiente e nunca entra em mensagem de erro. Erros são sempre sanitizados: sem
// chave e sem corpo bruto da resposta. O adaptador grava o áudio cru (MP3) em `saida`;
// a normalização para WAV é da tarefa 1.4.
import { writeFile } from 'node:fs/promises'
import type { GeneroVoz } from './voz'
import type { ProvedorVoz, VozProvedor } from './provedores_voz'
import { ErroOperacional } from './erros'
import type { FaixaEtaria } from './vozes_derivadas'

const URL_BASE = 'https://api.elevenlabs.io/v1'
const TEMPO_LIMITE_MS = 5 * 60_000
const FORMATO_SAIDA = 'mp3_44100_128'

// Categorias que a API devolve em `category`. Desconhecida cai em 'original'.
export type CategoriaEleven = 'premade' | 'cloned' | 'generated' | 'professional'

// Subconjunto de `fetch` usado pelo adaptador. Deixa o teste injetar `new Response(...)`.
export interface RequisicaoHttp {
  method?: string
  headers?: Record<string, string>
  body?: string
  signal?: AbortSignal
}

export interface RespostaHttp {
  ok: boolean
  status: number
  json(): Promise<unknown>
  arrayBuffer(): Promise<ArrayBuffer>
}

export type ClienteHttp = (url: string, init: RequisicaoHttp) => Promise<RespostaHttp>

export const cliente_http_real: ClienteHttp = (url, init) => fetch(url, init)

export const AVISO_ELEVEN_SEM_CHAVE =
  'O ElevenLabs não está configurado. Configure a variável ELEVENLABS_API_KEY para usar as vozes da nuvem.'

export interface PedidoSinteseEleven {
  chave: string
  voice_id: string
  texto: string
  modelo: string
  saida: string
  sinal?: AbortSignal
}

export interface ResultadoSinteseEleven {
  ok: boolean
  erro?: string
  sugestao?: string
}

interface TextoErro {
  erro: string
  sugestao: string
}

function falha(erro: string, sugestao: string): ResultadoSinteseEleven {
  return { ok: false, erro, sugestao }
}

function nome_do_erro(e: unknown): string {
  return e instanceof Error ? e.name : ''
}

// Timeout de 5 min somado ao cancelamento do job (mesmo padrão do Kokoro).
function sinal_com_tempo(sinal?: AbortSignal): AbortSignal {
  const tempo = AbortSignal.timeout(TEMPO_LIMITE_MS)
  return sinal ? AbortSignal.any([sinal, tempo]) : tempo
}

// Classifica falhas de transporte sem nunca expor chave ou corpo da resposta.
function classificar_erro(e: unknown, sinal?: AbortSignal): TextoErro {
  const nome = nome_do_erro(e)
  if (sinal?.aborted || nome === 'AbortError') {
    return { erro: 'A requisição ao ElevenLabs foi cancelada.', sugestao: 'Tente de novo quando quiser gerar a voz.' }
  }
  if (nome === 'TimeoutError') {
    return { erro: 'O ElevenLabs demorou demais para responder.', sugestao: 'Tente de novo em alguns minutos.' }
  }
  return {
    erro: 'Não foi possível falar com o ElevenLabs.',
    sugestao: 'Confira a conexão com a internet e a chave ELEVENLABS_API_KEY e tente de novo.',
  }
}

// Erros HTTP em pt-BR. O corpo bruto (que pode repetir a chave) nunca é lido aqui.
function classificar_http(status: number): TextoErro {
  if (status === 401 || status === 403) {
    return {
      erro: `O ElevenLabs recusou a chave (HTTP ${status}).`,
      sugestao: 'Confira a chave ELEVENLABS_API_KEY configurada no ambiente.',
    }
  }
  if (status === 429) {
    return {
      erro: 'O ElevenLabs limitou as requisições (HTTP 429).',
      sugestao: 'Aguarde alguns minutos e tente de novo.',
    }
  }
  return {
    erro: `O ElevenLabs respondeu com erro HTTP ${status}.`,
    sugestao: 'Tente de novo; se persistir, confira a chave e a conta no ElevenLabs.',
  }
}

function lancar_erro(http_ou_erro: TextoErro): never {
  throw new ErroOperacional(http_ou_erro.erro, http_ou_erro.sugestao)
}

// Categoria da biblioteca → origem do app: clonada; design (gerada/profissional); o resto
// é voz de catálogo (original).
export function origem_eleven(categoria: unknown): VozProvedor['origem'] {
  if (categoria === 'cloned') return 'clonada'
  if (categoria === 'generated' || categoria === 'professional') return 'design'
  return 'original'
}

export function genero_eleven(genero: unknown): GeneroVoz | null {
  if (genero === 'male') return 'masculino'
  if (genero === 'female') return 'feminino'
  return null
}

// FaixaEtaria do app: crianca/adulto/idoso. 'young' e 'middle_aged' caem em adulto;
// idade desconhecida (ou ausente) fica null.
export function faixa_eleven(idade: unknown): FaixaEtaria | null {
  if (idade === 'child') return 'crianca'
  if (idade === 'middle_aged' || idade === 'young') return 'adulto'
  if (idade === 'old') return 'idoso'
  return null
}

function texto_ou_null(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() !== '' ? valor : null
}

function voz_da_api(item: unknown): VozProvedor | null {
  if (!item || typeof item !== 'object') return null
  const v = item as Record<string, unknown>
  if (typeof v.voice_id !== 'string' || v.voice_id.trim() === '') return null
  const labels = v.labels && typeof v.labels === 'object' ? (v.labels as Record<string, unknown>) : {}
  return {
    id: v.voice_id,
    nome: texto_ou_null(v.name) ?? v.voice_id,
    idioma: texto_ou_null(labels.language),
    genero: genero_eleven(labels.gender),
    faixa_etaria: faixa_eleven(labels.age),
    origem: origem_eleven(v.category),
  }
}

// Lista as vozes da conta/biblioteca. Lança ErroOperacional já sanitizado; o catálogo
// transforma em aviso e mantém os demais provedores.
export async function listar_vozes_elevenlabs(
  cliente: ClienteHttp,
  chave: string,
  sinal?: AbortSignal,
): Promise<VozProvedor[]> {
  if (sinal?.aborted) lancar_erro(classificar_erro(new DOMException('cancelado', 'AbortError'), sinal))
  let resposta: RespostaHttp
  try {
    resposta = await cliente(`${URL_BASE}/voices`, {
      method: 'GET',
      headers: { 'xi-api-key': chave, Accept: 'application/json' },
      signal: sinal_com_tempo(sinal),
    })
  } catch (e: unknown) {
    lancar_erro(classificar_erro(e, sinal))
  }
  if (!resposta.ok) lancar_erro(classificar_http(resposta.status))
  let corpo: unknown
  try {
    corpo = await resposta.json()
  } catch {
    lancar_erro({
      erro: 'O ElevenLabs devolveu uma lista de vozes inválida.',
      sugestao: 'Tente de novo em alguns minutos.',
    })
  }
  const lista = (corpo as { voices?: unknown } | null)?.voices
  if (!Array.isArray(lista)) return []
  return lista.flatMap((item) => {
    const voz = voz_da_api(item)
    return voz ? [voz] : []
  })
}

// Sintetiza e grava o áudio cru (MP3) em `saida`. Nunca lança: devolve erro/sugestão em
// pt-BR, já sanitizados.
export async function sintetizar_elevenlabs(
  cliente: ClienteHttp,
  pedido: PedidoSinteseEleven,
): Promise<ResultadoSinteseEleven> {
  const { chave, voice_id, texto, modelo, saida, sinal } = pedido
  if (chave.trim() === '') return falha(AVISO_ELEVEN_SEM_CHAVE, 'Configure ELEVENLABS_API_KEY no ambiente.')
  if (voice_id.trim() === '') return falha('Informe a voz do ElevenLabs.', 'Escolha uma voz da lista e tente de novo.')
  if (texto.trim() === '') return falha('O texto da fala está vazio.', 'Gere o enredo da cena antes de sintetizar a voz.')
  if (sinal?.aborted) {
    const t = classificar_erro(new DOMException('cancelado', 'AbortError'), sinal)
    return falha(t.erro, t.sugestao)
  }

  const url = `${URL_BASE}/text-to-speech/${encodeURIComponent(voice_id)}?output_format=${FORMATO_SAIDA}`
  let resposta: RespostaHttp
  try {
    resposta = await cliente(url, {
      method: 'POST',
      headers: { 'xi-api-key': chave, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text: texto, model_id: modelo }),
      signal: sinal_com_tempo(sinal),
    })
  } catch (e: unknown) {
    const t = classificar_erro(e, sinal)
    return falha(t.erro, t.sugestao)
  }
  if (!resposta.ok) {
    const t = classificar_http(resposta.status)
    return falha(t.erro, t.sugestao)
  }

  let bytes: ArrayBuffer
  try {
    bytes = await resposta.arrayBuffer()
  } catch {
    return falha('O ElevenLabs devolveu um áudio inválido.', 'Tente de novo em alguns minutos.')
  }
  if (bytes.byteLength === 0) {
    return falha('O ElevenLabs devolveu um áudio vazio.', 'Tente de novo em alguns minutos.')
  }
  try {
    await writeFile(saida, Buffer.from(bytes))
  } catch {
    return falha('Não foi possível gravar o áudio do ElevenLabs.', 'Confira a pasta de saída e tente de novo.')
  }
  return { ok: true }
}

// Provedor do catálogo. Sem chave fica `disponivel: false`: o catálogo avisa e nem chama
// `listar`; o app continua funcionando só com o Kokoro.
export function provedor_eleven(chave: string | null, cliente: ClienteHttp = cliente_http_real): ProvedorVoz {
  const chave_valida = typeof chave === 'string' && chave.trim() !== ''
  return {
    nome: 'eleven',
    aviso_indisponivel: AVISO_ELEVEN_SEM_CHAVE,
    disponivel: chave_valida,
    listar: async (): Promise<VozProvedor[]> => {
      if (!chave_valida) return []
      return listar_vozes_elevenlabs(cliente, chave)
    },
    custo_creditos_por_caractere: 1,
    modelo_padrao: 'eleven_multilingual_v2',
  }
}
