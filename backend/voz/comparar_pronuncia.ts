// vozes-gratis · 3.1 · Comparação de pronúncia (spec checagem-pronuncia; design D5).
// Função pura: compara o texto esperado da cena com a transcrição do áudio.
//
// Normalização (nos dois lados, só para comparar):
// - minúsculas, sem acentos e sem pontuação;
// - inteiros de 0 a 9999 viram palavras por extenso em pt-BR ("1960" →
//   "mil novecentos e sessenta"), mesmo com algarismo e extenso misturados;
// - "1.000" (separador de milhar) vira "1000" antes do extenso;
// - decimais simples "3,5" viram "tres virgula cinco" (a parte decimal é lida
//   como inteiro: "3,25" → "tres virgula vinte e cinco");
// - formas femininas de números ("uma", "duas", "duzentas"...) viram masculinas,
//   porque o whisper concorda com o substantivo e o extenso daqui é masculino;
// - ordinais ("1º", "2ª") e números acima de 9999 ficam como estão (decisão
//   consciente: são raros na narração e o extenso deles depende do gênero);
// - palavras com hífen viram palavras separadas ("guarda-chuva" → "guarda chuva").
//
// A semelhança é 1 − WER (Levenshtein entre palavras), limitada a [0, 1]. O
// trecho divergente usa as palavras originais (sem a pontuação das pontas).

export const LIMITE_PRONUNCIA = 0.85

/** Máximo de palavras de cada lado no trecho divergente. */
const MAX_PALAVRAS_TRECHO = 6

export interface TrechoDivergente {
  esperado: string
  ouvido: string
}

export interface ResultadoPronuncia {
  semelhanca: number
  trecho: TrechoDivergente | null
}

const UNIDADES = [
  'zero', 'um', 'dois', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove',
  'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove',
]
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
const CENTENAS = [
  '', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos',
  'seiscentos', 'setecentos', 'oitocentos', 'novecentos',
]

/** Variantes que o whisper escreve e que equivalem ao extenso daqui. */
const EQUIVALENTES: Record<string, string> = {
  uma: 'um',
  duas: 'dois',
  catorze: 'quatorze',
  duzentas: 'duzentos',
  trezentas: 'trezentos',
  quatrocentas: 'quatrocentos',
  quinhentas: 'quinhentos',
  seiscentas: 'seiscentos',
  setecentas: 'setecentos',
  oitocentas: 'oitocentos',
  novecentas: 'novecentos',
}

/** Extenso de 0 a 999. */
function extenso_ate_999(n: number): string {
  if (n < 20) return UNIDADES[n]
  if (n < 100) {
    const resto = n % 10
    return resto === 0 ? DEZENAS[n / 10] : `${DEZENAS[Math.floor(n / 10)]} e ${UNIDADES[resto]}`
  }
  if (n === 100) return 'cem'
  const resto = n % 100
  const centena = CENTENAS[Math.floor(n / 100)]
  return resto === 0 ? centena : `${centena} e ${extenso_ate_999(resto)}`
}

/** Extenso de 0 a 9999, sem acentos (já no formato normalizado). */
export function numero_por_extenso(n: number): string {
  if (n < 1000) return extenso_ate_999(n)
  const milhar = Math.floor(n / 1000)
  const resto = n % 1000
  const mil = milhar === 1 ? 'mil' : `${UNIDADES[milhar]} mil`
  if (resto === 0) return mil
  // "e" depois do "mil" só quando o resto é menor que 100 ou centena redonda.
  const usa_e = resto < 100 || resto % 100 === 0
  return `${mil}${usa_e ? ' e' : ''} ${extenso_ate_999(resto)}`
}

function sem_acentos(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '')
}

/** Palavras normalizadas de um token original (pode ser nenhuma). */
export function normalizar_token(token: string): string[] {
  let t = sem_acentos(token.toLowerCase()).replace(/^[^a-z0-9]+|[^a-z0-9ºª]+$/g, '')
  if (!t) return []
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  if (/^\d+$/.test(t)) {
    const n = Number(t)
    return n <= 9999 ? numero_por_extenso(n).split(' ') : [t]
  }
  const decimal = /^(\d+),(\d+)$/.exec(t)
  if (decimal && Number(decimal[1]) <= 9999 && Number(decimal[2]) <= 9999) {
    return [
      ...numero_por_extenso(Number(decimal[1])).split(' '),
      'virgula',
      ...numero_por_extenso(Number(decimal[2])).split(' '),
    ]
  }
  if (/^\d+[ºª]$/.test(t)) return [t]
  return t
    .split(/[^a-z0-9]+/)
    .filter(p => p.length > 0)
    .map(p => EQUIVALENTES[p] ?? p)
}

interface TextoNormalizado {
  /** Tokens originais, sem a pontuação das pontas. */
  originais: string[]
  /** Palavras normalizadas. */
  palavras: string[]
  /** Para cada palavra normalizada, o índice do token original. */
  origem: number[]
}

function normalizar(texto: string): TextoNormalizado {
  const originais: string[] = []
  const palavras: string[] = []
  const origem: number[] = []
  for (const token of texto.split(/\s+/).filter(t => t.length > 0)) {
    const normais = normalizar_token(token)
    if (normais.length === 0) continue
    const indice = originais.length
    originais.push(token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}ºª]+$/gu, ''))
    for (const p of normais) {
      palavras.push(p)
      origem.push(indice)
    }
  }
  return { originais, palavras, origem }
}

type Operacao =
  | { tipo: 'igual' | 'troca'; i: number; j: number }
  | { tipo: 'falta'; i: number }
  | { tipo: 'sobra'; j: number }

/** Distância de Levenshtein entre palavras e o alinhamento correspondente. */
function alinhar(a: string[], b: string[]): { distancia: number; operacoes: Operacao[] } {
  const n = a.length
  const m = b.length
  const d: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = 0; i <= n; i++) d[i][0] = i
  for (let j = 0; j <= m; j++) d[0][j] = j
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j - 1] + custo, d[i - 1][j] + 1, d[i][j - 1] + 1)
    }
  }
  const operacoes: Operacao[] = []
  let i = n
  let j = m
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      operacoes.push({ tipo: a[i - 1] === b[j - 1] ? 'igual' : 'troca', i: i - 1, j: j - 1 })
      i--
      j--
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      operacoes.push({ tipo: 'falta', i: i - 1 })
      i--
    } else {
      operacoes.push({ tipo: 'sobra', j: j - 1 })
      j--
    }
  }
  operacoes.reverse()
  return { distancia: d[n][m], operacoes }
}

/** Primeiro trecho divergente, com as palavras originais de cada lado. */
function primeiro_trecho(
  operacoes: Operacao[],
  esperado: TextoNormalizado,
  ouvido: TextoNormalizado,
): TrechoDivergente | null {
  const inicio = operacoes.findIndex(op => op.tipo !== 'igual')
  if (inicio < 0) return null
  const lado_esperado: number[] = []
  const lado_ouvido: number[] = []
  for (let k = inicio; k < operacoes.length; k++) {
    const op = operacoes[k]
    if (op.tipo === 'igual') break
    if (op.tipo !== 'sobra') {
      const o = esperado.origem[op.i]
      if (!lado_esperado.includes(o)) lado_esperado.push(o)
    }
    if (op.tipo !== 'falta') {
      const o = ouvido.origem[op.j]
      if (!lado_ouvido.includes(o)) lado_ouvido.push(o)
    }
  }
  const montar = (indices: number[], texto: TextoNormalizado) =>
    indices
      .slice(0, MAX_PALAVRAS_TRECHO)
      .map(x => texto.originais[x])
      .join(' ')
  return { esperado: montar(lado_esperado, esperado), ouvido: montar(lado_ouvido, ouvido) }
}

export function comparar_pronuncia(texto_esperado: string, texto_transcrito: string): ResultadoPronuncia {
  const esperado = normalizar(texto_esperado)
  const ouvido = normalizar(texto_transcrito)
  const { distancia, operacoes } = alinhar(esperado.palavras, ouvido.palavras)
  const total = esperado.palavras.length
  // Sem texto esperado: só é fiel se a transcrição também estiver vazia.
  const wer = total === 0 ? (ouvido.palavras.length === 0 ? 0 : 1) : distancia / total
  const semelhanca = Math.min(1, Math.max(0, 1 - wer))
  return { semelhanca, trecho: primeiro_trecho(operacoes, esperado, ouvido) }
}
