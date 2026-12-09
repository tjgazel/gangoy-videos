// resumo-fiel-documento · 3.3 · D8 · Conferência invertida do modo resumo: os nomes próprios
// (inicial maiúscula fora do começo da frase) e os números com algarismos das falas precisam
// aparecer no recorte (ou nos nomes extras: elenco e título). Compara sem acento e sem maiúsculas.

const PALAVRA = /[\p{L}\p{N}]+/gu
// Pontuação que abre uma frase nova: fim de frase, dois-pontos, travessões e hífen de diálogo.
const ABRE_FRASE = /[.!?…:—–-]$/
// Aspas, parênteses e colchetes não contam ao procurar o que vem antes da palavra.
const ENVOLTORIO = /[\s"'“”‘’«»()[\]]+$/u

function chave(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function palavras_da_fonte(fonte: string, extras: string[]): Set<string> {
  const conjunto = new Set<string>()
  for (const texto of [fonte, ...extras]) {
    for (const m of chave(texto).matchAll(PALAVRA)) conjunto.add(m[0])
  }
  return conjunto
}

function comeca_frase(texto: string, posicao: number): boolean {
  const antes = texto.slice(0, posicao).replace(ENVOLTORIO, '')
  return antes === '' || ABRE_FRASE.test(antes)
}

export function termos_sem_fonte(falas: string[], fonte: string, extras: string[] = []): string[] {
  const fonte_palavras = palavras_da_fonte(fonte, extras)
  const vistos = new Set<string>()
  const faltando: string[] = []
  for (const fala of falas) {
    for (const m of fala.matchAll(PALAVRA)) {
      const termo = m[0]
      const numero = /^\p{N}+$/u.test(termo)
      const nome = !numero && termo.length > 1 && /^\p{Lu}/u.test(termo) && !comeca_frase(fala, m.index ?? 0)
      if (!numero && !nome) continue
      const k = chave(termo)
      if (fonte_palavras.has(k) || vistos.has(k)) continue
      vistos.add(k)
      faltando.push(termo)
    }
  }
  return faltando
}
