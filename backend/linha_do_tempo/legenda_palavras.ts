// narracao-primeiro · 4.1 · Legenda por palavra (função pura).
// Agrupa as palavras da fala em blocos de até `max_palavras` e até 2 linhas de 42 caracteres,
// sem atravessar frase nem cena. Os tempos das palavras viram absolutos no episódio.
import type { ItemLegenda, PalavraLegenda } from '../../compartilhado/contratos/linha_do_tempo'

export const LIMITE_LINHA_LEGENDA = 42

// Palavra como vem de `cenas.voz_palavras`: tempos em segundos relativos ao início da fala.
export interface PalavraFala { texto: string; inicio: number; fim: number }
export interface CenaComPalavras { cena_id: string; inicio_s: number; palavras: PalavraFala[] }

const FIM_DE_FRASE = /[.!?…]["')\]»”’]*$/

// Cabe em até 2 linhas de 42 (palavra solta maior que a linha não é cortada).
function cabe_em_duas_linhas(palavras: string[]): boolean {
  const total = palavras.join(' ')
  if (palavras.length === 1 || total.length <= LIMITE_LINHA_LEGENDA) return true
  for (let i = 1; i < palavras.length; i++) {
    const a = palavras.slice(0, i).join(' ')
    const b = palavras.slice(i).join(' ')
    if (a.length <= LIMITE_LINHA_LEGENDA && b.length <= LIMITE_LINHA_LEGENDA) return true
  }
  return false
}

export function montar_legenda_palavras(cenas: CenaComPalavras[], max_palavras = 4): ItemLegenda[] {
  const itens: ItemLegenda[] = []
  for (const cena of cenas) {
    let bloco: PalavraLegenda[] = []
    let n = 0
    const fechar = (): void => {
      if (bloco.length === 0) return
      n += 1
      itens.push({
        id: `legenda-${cena.cena_id}-${n}`,
        cena_id: cena.cena_id,
        inicio_s: bloco[0].inicio_s,
        fim_s: bloco[bloco.length - 1].fim_s,
        palavras: bloco,
      })
      bloco = []
    }
    for (const p of cena.palavras) {
      const palavra: PalavraLegenda = {
        texto: p.texto,
        inicio_s: cena.inicio_s + p.inicio,
        fim_s: cena.inicio_s + Math.max(p.fim, p.inicio),
      }
      const textos = [...bloco.map((b) => b.texto), palavra.texto]
      if (bloco.length >= max_palavras || !cabe_em_duas_linhas(textos)) fechar()
      bloco.push(palavra)
      if (FIM_DE_FRASE.test(palavra.texto)) fechar()
    }
    fechar()
  }
  return itens
}
