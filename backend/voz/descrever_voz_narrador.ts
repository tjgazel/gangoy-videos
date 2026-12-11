// vozes-das-referencias · 4.1 · Descrição da voz do narrador pelo perfil (design D7): moldura com sotaque + "narrator",
// traços tirados das medidas no código e 2 a 4 traços de tom escritos pelo modelo do sistema, no máximo 30 palavras.
import { LIMITES_CHECAGEM_VOZ } from '../../compartilhado/contratos/checagem_voz'
import { LIMITES_NARRADOR, sotaque_do_idioma, type SotaqueNarrador } from '../../compartilhado/contratos/narrador'
import { chamar_ollama_json, pedido_das_fases, type FuncaoChatOllama } from '../roteiro/enredo'
import { limitar_palavras, moldura, type FaixaVoz, type GeneroVoz } from './descrever_voz'

const MAX_TRACOS = 4

export interface EntradaDescricaoNarrador {
  genero: GeneroVoz
  faixa_etaria: FaixaVoz
  altura_hz: number | null
  ppm_fala: number | null
  variacao_st: number | null
  /** Tom do narrador, em português (escrito no estudo da referência). */
  tom: string
  /** Sotaque do perfil; só vale quando a referência é do idioma do canal. */
  sotaque: SotaqueNarrador | null
  idioma_referencia: string | null
  idioma_canal: 'pt' | 'en'
  /** Sotaque corrigido pelo usuário: vale sempre. */
  sotaque_escolhido?: SotaqueNarrador | null
}

/** Sotaque a pedir: o escolhido; senão o do perfil (referência do idioma do canal); senão o padrão do idioma do canal. */
export function sotaque_da_descricao(e: Pick<EntradaDescricaoNarrador, 'sotaque' | 'idioma_referencia' | 'idioma_canal' | 'sotaque_escolhido'>): SotaqueNarrador {
  if (e.sotaque_escolhido) return e.sotaque_escolhido
  if (e.sotaque && e.idioma_referencia === e.idioma_canal) return e.sotaque
  return sotaque_do_idioma(e.idioma_canal) ?? 'brasileiro'
}

function tracos_medidos(e: EntradaDescricaoNarrador): string[] {
  const tracos: string[] = []
  if (e.altura_hz !== null && Number.isFinite(e.altura_hz)) {
    const { min, max } = LIMITES_CHECAGEM_VOZ.faixas_f0[e.genero][e.faixa_etaria]
    const terco = (max - min) / 3
    if (e.altura_hz < min + terco) tracos.push('deep, low-pitched voice')
    else if (e.altura_hz > max - terco) tracos.push('bright, higher-pitched voice')
  }
  if (e.ppm_fala !== null && Number.isFinite(e.ppm_fala)) {
    if (e.ppm_fala < LIMITES_NARRADOR.ritmo.lento_ppm) tracos.push('slow, measured pace')
    else if (e.ppm_fala > LIMITES_NARRADOR.ritmo.rapido_ppm) tracos.push('fast, energetic pace')
  }
  if (e.variacao_st !== null && Number.isFinite(e.variacao_st)) {
    if (e.variacao_st < LIMITES_NARRADOR.entonacao.calma_st) tracos.push('calm, steady intonation')
    else if (e.variacao_st > LIMITES_NARRADOR.entonacao.expressiva_st) tracos.push('expressive, dynamic intonation')
    else tracos.push('natural, moderate intonation')
  }
  return tracos
}

function montar_prompt(tom: string): string {
  return [
    'You describe how a documentary narrator sounds, for a text-to-voice model.',
    `The narrator's tone, in Portuguese: ${tom}`,
    `Reply only with JSON {"tracos": "..."} where tracos is 2 to ${MAX_TRACOS} short English traits of timbre and manner that fit that tone, separated by commas.`,
    'Do not mention gender, age, accent, pitch or speed.',
  ].join('\n')
}

async function tracos_do_modelo(chat: FuncaoChatOllama, modelo: string, tom: string, signal?: AbortSignal): Promise<string[]> {
  if (!modelo || tom.trim() === '') return []
  try {
    const bruto = await chamar_ollama_json(chat, pedido_das_fases(modelo, montar_prompt(tom)), signal)
    const texto = bruto && typeof bruto === 'object' ? (bruto as { tracos?: unknown }).tracos : null
    if (typeof texto !== 'string') return []
    return texto.slice(0, 200).split(',').map((t) => t.replace(/^(and|e)\s+/i, '').trim()).filter((t) => t !== '').slice(0, MAX_TRACOS)
  } catch (erro) {
    if (signal?.aborted) throw erro
    return []
  }
}

const PALAVRA_ENTONACAO = /intonation|inflection|emphasis|expressive|dynamic|monoton|animated|lively/i
const palavras_de = (t: string): string[] => (t.toLowerCase().match(/[a-z]{4,}/g) ?? [])

/** Traços do modelo sem o que repete as medidas: com a entonação medida, os termos de entonação do modelo saem;
 *  traço que reaproveita palavra de um traço anterior também sai. */
function sem_repeticao(medidos: string[], do_modelo: string[], entonacao_medida: boolean): string[] {
  const vistas = new Set(medidos.flatMap(palavras_de))
  const saida: string[] = []
  for (const t of do_modelo) {
    if (entonacao_medida && PALAVRA_ENTONACAO.test(t)) continue
    const p = palavras_de(t)
    if (p.some((w) => vistas.has(w))) continue
    p.forEach((w) => vistas.add(w))
    saida.push(t)
  }
  return saida
}

export async function descrever_voz_narrador(
  chat: FuncaoChatOllama,
  modelo: string,
  entrada: EntradaDescricaoNarrador,
  signal?: AbortSignal,
): Promise<string> {
  const base = `${moldura(entrada.genero, entrada.faixa_etaria, entrada.idioma_canal, sotaque_da_descricao(entrada))}, narrator`
  const medidos = tracos_medidos(entrada)
  const do_modelo = sem_repeticao([base, ...medidos], await tracos_do_modelo(chat, modelo, entrada.tom, signal), entrada.variacao_st !== null && Number.isFinite(entrada.variacao_st))
  return limitar_palavras([base, ...medidos, ...do_modelo].join(', '))
}
