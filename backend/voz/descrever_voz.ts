// vozes-automaticas · 3.1 · Descrição da voz pela ficha (design D7): a moldura (gênero, faixa e sotaque)
// é fixa no código; o modelo do sistema só escreve de 3 a 6 traços de timbre e jeito em inglês.
import { chamar_ollama_json, pedido_das_fases, type FuncaoChatOllama } from '../roteiro/enredo'

export type GeneroVoz = 'feminino' | 'masculino'
export type FaixaVoz = 'crianca' | 'adulto' | 'idoso'
export type IdiomaDescricao = 'pt' | 'en'
// Sentido do ajuste por altura. Local por ora: unificar com o contrato `checagem_voz` depois.
export type SentidoAjusteAltura = 'mais_aguda' | 'mais_grave'

export interface FichaVoz {
  nome: string
  genero: GeneroVoz
  faixa_etaria: FaixaVoz
  descricao_visual?: string | null
  descricao_visual_en?: string | null
}

// Palavras que puxam a voz de criança para o grave; saem dos traços quando a faixa é criança.
export const PALAVRAS_GRAVES: readonly string[] = [
  'whispery', 'whisper', 'slow', 'deep', 'low', 'low-pitched', 'raspy', 'husky', 'gravelly', 'hoarse', 'gruff', 'booming', 'heavy', 'dark',
]
const MAX_PALAVRAS = 30
const MAX_TRACOS_CHARS = 200

const SOTAQUE: Record<IdiomaDescricao, string> = { pt: 'Brazilian', en: 'American' }
const TEXTO_MOLDURA: Record<FaixaVoz, Record<GeneroVoz, string>> = {
  crianca: { masculino: 'boy around nine years old, child male voice', feminino: 'girl around nine years old, child female voice' },
  adulto: { masculino: 'man in his thirties, adult male voice', feminino: 'woman in her thirties, adult female voice' },
  idoso: { masculino: 'elderly gentleman in his seventies, elderly male voice', feminino: 'elderly lady in her seventies, elderly female voice' },
}

export function moldura(genero: GeneroVoz, faixa: FaixaVoz, idioma: IdiomaDescricao): string {
  const texto = TEXTO_MOLDURA[faixa][genero]
  const artigo = /^[aeiou]/i.test(SOTAQUE[idioma]) ? 'An' : 'A'
  return `${artigo} ${SOTAQUE[idioma]} ${texto}`
}

function montar_prompt(ficha: FichaVoz): string {
  const visual = (ficha.descricao_visual_en ?? '').trim() || (ficha.descricao_visual ?? '').trim()
  return [
    'You describe how a character sounds, for a text-to-voice model.',
    `Character: ${ficha.nome}. Gender: ${ficha.genero}. Age group: ${ficha.faixa_etaria}.`,
    visual ? `Look and personality: ${visual}` : '',
    'Reply only with JSON {"tracos": "..."} where tracos is 3 to 6 short English traits of timbre, pace and manner, separated by commas.',
    'Do not mention gender, age or accent.',
  ].filter((l) => l !== '').join('\n')
}

function limpar_tracos(bruto: unknown, faixa: FaixaVoz): string {
  const texto = bruto && typeof bruto === 'object' ? (bruto as { tracos?: unknown }).tracos : null
  if (typeof texto !== 'string') return ''
  const graves = new Set(PALAVRAS_GRAVES)
  const termos = texto.slice(0, MAX_TRACOS_CHARS).split(',').map((t) => t.trim()).filter((t) => t !== '')
  const limpos = termos
    .map((t) => (faixa === 'crianca' ? t.split(/\s+/).filter((p) => !graves.has(p.toLowerCase().replace(/[^a-z-]/g, ''))).join(' ') : t))
    .map((t) => t.replace(/^(and|e)\s+/i, '').trim())
    .filter((t) => t !== '')
  return limpos.join(', ')
}

// Moldura fixa + traços do modelo, no máximo 30 palavras. Falha do modelo (não cancelamento) ou
// modelo vazio: só a moldura.
export async function descrever_voz(
  chat: FuncaoChatOllama,
  modelo: string,
  ficha: FichaVoz,
  idioma: IdiomaDescricao,
  signal?: AbortSignal,
): Promise<string> {
  const base = moldura(ficha.genero, ficha.faixa_etaria, idioma)
  if (!modelo) return base
  let tracos = ''
  try {
    tracos = limpar_tracos(await chamar_ollama_json(chat, pedido_das_fases(modelo, montar_prompt(ficha)), signal), ficha.faixa_etaria)
  } catch (erro) {
    if (signal?.aborted) throw erro
    return base
  }
  if (!tracos) return base
  return `${base}, ${tracos}`.split(/\s+/).slice(0, MAX_PALAVRAS).join(' ')
}

// Acrescenta o ajuste de altura à descrição (design D7): depois de falhas de altura no mesmo sentido.
export function ajustar_altura(descricao: string, sentido: SentidoAjusteAltura): string {
  return `${descricao}, ${sentido === 'mais_aguda' ? 'high-pitched, bright voice' : 'lower-pitched, warm voice'}`
}
