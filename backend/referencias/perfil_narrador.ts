// vozes-das-referencias · 2.2 · Perfil do narrador do canal, sem IA (design D4): gênero da maioria (empate fica
// indefinido), mediana da altura dos vídeos desse gênero, médias da variação e do ritmo, tom e sotaque mais
// frequentes. Usada pelo `resumir_canal` e pela voz do narrador (referência sem ficha do canal).
import type { PerfilNarrador, PerfilNarradorCanal } from '../../compartilhado/contratos/narrador'

// Palavras que não podem encerrar o tom (sobraria uma frase pela metade).
const PENDENTES = /\s+(?:de|do|da|dos|das|em|no|na|nos|nas|com|sem|e|ou|a|o|as|os|um|uma|para|por|que|mas|como|tipo|estilo|the|of|and|to|in|with|a|an|style)$/i

/** Tom do narrador em palavras: sem números nem Hz/ppm (as medidas ficam nos campos próprios), cortado por palavra
 *  sem terminar em preposição, vírgula ou ponto. */
export function limpar_tom_narrador(bruto: string, max = 120): string {
  let s = bruto
    .replace(/\s*\([^)]*\d[^)]*\)/g, '')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:hz|ppm|st|semitons?|palavras por minuto)?(?![\p{L}\d])/giu, '')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/([,;:])(?:\s*[,;:])+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  if (s.length > max) {
    const janela = s.slice(0, max + 1)
    const fim_frase = Math.max(janela.lastIndexOf('. '), janela.lastIndexOf('! '), janela.lastIndexOf('? '))
    if (fim_frase > 0) s = s.slice(0, fim_frase)
    else s = /\s/.test(s[max]) ? s.slice(0, max) : janela.slice(0, Math.max(janela.lastIndexOf(' '), 0))
  }
  for (let anterior = ''; anterior !== s;) {
    anterior = s
    s = s.replace(/[\s,;:.\-–]+$/, '').replace(PENDENTES, '')
  }
  return s
}

const numeros = (v: (number | null | undefined)[]): number[] => v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
const arredondar = (v: number): number => Math.round(v * 10) / 10

function mediana(v: number[]): number | null {
  if (v.length === 0) return null
  const o = [...v].sort((a, b) => a - b)
  const m = o.length >> 1
  return arredondar(o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2)
}

function media(v: number[]): number | null {
  return v.length ? arredondar(v.reduce((a, b) => a + b, 0) / v.length) : null
}

// O valor que mais se repete; no empate, o que apareceu primeiro.
function mais_frequente<T>(v: T[]): T | null {
  const contagem = new Map<T, number>()
  for (const x of v) contagem.set(x, (contagem.get(x) ?? 0) + 1)
  let melhor: T | null = null
  let n = 0
  for (const [x, c] of contagem) if (c > n) { melhor = x; n = c }
  return melhor
}

export function resumir_narrador(perfis: (PerfilNarrador | null | undefined)[]): PerfilNarradorCanal | null {
  const todos = perfis.filter((p): p is PerfilNarrador => !!p)
  if (todos.length === 0) return null
  const masc = todos.filter((p) => p.genero === 'masculino').length
  const fem = todos.filter((p) => p.genero === 'feminino').length
  const genero = masc === fem ? null : masc > fem ? 'masculino' : 'feminino'
  // Com gênero definido, só os vídeos desse gênero entram; sem ele, todos entram (e a altura fica indefinida).
  const grupo = genero ? todos.filter((p) => p.genero === genero) : todos
  return {
    genero,
    faixa_etaria: 'adulto',
    altura_hz: genero ? mediana(numeros(grupo.map((p) => p.altura_hz))) : null,
    variacao_st: media(numeros(grupo.map((p) => p.variacao_st))),
    ppm_fala: media(numeros(grupo.map((p) => p.ppm_fala))),
    tom: mais_frequente(grupo.map((p) => limpar_tom_narrador(p.tom)).filter(Boolean)) ?? '',
    sotaque: mais_frequente(grupo.map((p) => p.sotaque).filter((s): s is NonNullable<typeof s> => s !== null)),
    videos: grupo.length,
  }
}
