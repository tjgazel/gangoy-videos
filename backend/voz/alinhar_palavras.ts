// narracao-primeiro · 3.2 · D2 · Alinhamento das palavras ouvidas ao texto do roteiro.
// Função pura: as palavras guardadas são as do texto falado (sem rubrica), na grafia do
// roteiro, com os tempos da transcrição.
// - Tokens do roteiro × palavras ouvidas são normalizados (minúsculas, sem acento/pontuação,
//   número por extenso) em "unidades" e casados por LCS.
// - Entre duas âncoras, trechos com a mesma contagem casam 1:1; com contagens diferentes o
//   tempo do trecho é dividido pelo tamanho das palavras do roteiro.
// - Palavra do roteiro sem palavra ouvida correspondente é interpolada entre as vizinhas
//   (início = fim da anterior, fim = início da seguinte); palavra ouvida sobrando é descartada.
import { normalizar_token } from './comparar_pronuncia'
import { limpar_rubrica } from './fala'
import type { PalavraFala } from './transcritor'

interface Unidade { dono: number; u: string }

function unidades(tokens: string[]): Unidade[] {
  return tokens.flatMap((t, dono) => normalizar_token(t).map((u) => ({ dono, u })))
}

// Pares [índice no roteiro, índice no ouvido] da subsequência comum mais longa.
function lcs(a: Unidade[], b: Unidade[]): Array<[number, number]> {
  const n = a.length
  const m = b.length
  const d: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      d[i][j] = a[i].u === b[j].u ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1])
    }
  }
  const pares: Array<[number, number]> = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i].u === b[j].u) { pares.push([i, j]); i++; j++ }
    else if (d[i + 1][j] >= d[i][j + 1]) i++
    else j++
  }
  return pares
}

/**
 * Alinha `ouvidas` ao `texto` do roteiro. Sem palavras ouvidas (ou sem palavras no texto)
 * devolve lista vazia: não há tempo para dar.
 */
export function alinhar_palavras(texto: string, ouvidas: PalavraFala[]): PalavraFala[] {
  const tokens = limpar_rubrica(texto).split(/\s+/).filter((t) => normalizar_token(t).length > 0)
  if (tokens.length === 0 || ouvidas.length === 0) return []

  const u_roteiro = unidades(tokens)
  const u_ouvido = unidades(ouvidas.map((o) => o.texto))
  // Por token do roteiro: faixa de palavras ouvidas que casaram (null = sem par).
  const par: Array<{ de: number; ate: number } | null> = tokens.map(() => null)
  for (const [i, j] of lcs(u_roteiro, u_ouvido)) {
    const t = u_roteiro[i].dono
    const o = u_ouvido[j].dono
    const atual = par[t]
    par[t] = atual ? { de: Math.min(atual.de, o), ate: Math.max(atual.ate, o) } : { de: o, ate: o }
  }

  const saida: PalavraFala[] = tokens.map((t) => ({ texto: t, inicio: 0, fim: 0 }))
  const peso = (t: string): number => Math.max(1, normalizar_token(t).join('').length)
  // Reparte [ini, fim] entre os tokens [a, b) proporcionalmente ao tamanho.
  const repartir = (a: number, b: number, ini: number, fim: number): void => {
    const total = tokens.slice(a, b).reduce((s, t) => s + peso(t), 0)
    let cursor = ini
    let acumulado = 0
    for (let k = a; k < b; k++) {
      acumulado += peso(tokens[k])
      const ate = k === b - 1 ? fim : ini + ((fim - ini) * acumulado) / total
      saida[k] = { texto: tokens[k], inicio: cursor, fim: ate }
      cursor = ate
    }
  }

  let ultimo_ouvido = -1 // última palavra ouvida já consumida por uma âncora
  let fim_anterior = 0
  let k = 0
  while (k < tokens.length) {
    const p = par[k]
    if (p && p.de > ultimo_ouvido) {
      saida[k] = { texto: tokens[k], inicio: ouvidas[p.de].inicio, fim: ouvidas[p.ate].fim }
      ultimo_ouvido = p.ate
      fim_anterior = saida[k].fim
      k++
      continue
    }
    // Trecho sem par: tokens [k, f) até a próxima âncora (ou o fim).
    let f = k
    while (f < tokens.length && !(par[f] && par[f]!.de > ultimo_ouvido)) f++
    const proximo = f < tokens.length ? par[f]!.de : ouvidas.length
    const livres = ouvidas.slice(ultimo_ouvido + 1, proximo)
    const n = f - k
    if (livres.length === n) {
      for (let q = 0; q < n; q++) saida[k + q] = { texto: tokens[k + q], inicio: livres[q].inicio, fim: livres[q].fim }
    } else if (livres.length > 0) {
      repartir(k, f, livres[0].inicio, livres[livres.length - 1].fim)
    } else {
      const inicio_seguinte = f < tokens.length ? ouvidas[par[f]!.de].inicio : fim_anterior
      repartir(k, f, fim_anterior, Math.max(fim_anterior, inicio_seguinte))
    }
    if (livres.length > 0) ultimo_ouvido = proximo - 1
    fim_anterior = saida[f - 1].fim
    k = f
  }

  // Garante tempos crescentes (âncoras fora de ordem entre tokens, arredondamentos).
  let anterior = 0
  for (const p of saida) {
    p.inicio = Math.max(p.inicio, anterior)
    p.fim = Math.max(p.fim, p.inicio)
    anterior = p.inicio
  }
  return saida
}
