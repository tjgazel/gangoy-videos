// Intervalo de páginas do PDF: mesma regra do servidor. Com rótulos, vale a primeira página com o
// rótulo (o fim, a partir do início); sem rótulos, a posição inteira 1..N. Vazio = primeira (início)
// ou última (fim).
import type { AnaliseDocumento } from '@/api'

export const LIMITE_RECORTE = 1_000_000
export const CARACTERES_POR_MINUTO = 600

type Resolvido = { indice: number; erro: null } | { indice: null; erro: string }

function resolver(valor: string, a: AnaliseDocumento, fim: boolean, desde: number): Resolvido {
  const v = valor.trim()
  if (!v) return { indice: fim ? a.paginas - 1 : 0, erro: null }
  if (a.rotulos) {
    const i = a.rotulos.findIndex((r, k) => k >= desde && r === v)
    if (i >= 0) return { indice: i, erro: null }
    if (fim && a.rotulos.includes(v)) return { indice: null, erro: 'A página final vem antes da inicial.' }
    return { indice: null, erro: `A página "${v}" não existe no PDF.` }
  }
  if (!/^\d+$/.test(v) || Number(v) < 1 || Number(v) > a.paginas) {
    return { indice: null, erro: `A página "${v}" não existe no PDF.` }
  }
  const i = Number(v) - 1
  if (fim && i < desde) return { indice: null, erro: 'A página final vem antes da inicial.' }
  return { indice: i, erro: null }
}

export interface DadosIntervalo {
  comeco_inicio: string
  comeco_fim: string
  caracteres: number
  episodios: number
}

export interface Intervalo {
  erro_inicio: string | null
  erro_fim: string | null
  dados: DadosIntervalo | null
}

export function calcular_intervalo(
  a: AnaliseDocumento,
  pagina_inicio: string,
  pagina_fim: string,
  minutos_por_episodio?: number,
): Intervalo {
  const ini = resolver(pagina_inicio, a, false, 0)
  if (ini.erro !== null) return { erro_inicio: ini.erro, erro_fim: null, dados: null }
  const fim = resolver(pagina_fim, a, true, ini.indice)
  if (fim.erro !== null) return { erro_inicio: null, erro_fim: fim.erro, dados: null }
  const paginas = fim.indice - ini.indice + 1
  const caracteres = a.tamanhos.slice(ini.indice, fim.indice + 1).reduce((x, y) => x + y, 0) + 2 * (paginas - 1)
  if (caracteres > LIMITE_RECORTE) {
    return { erro_inicio: null, erro_fim: 'O recorte passa de 1.000.000 de caracteres. Escolha menos páginas.', dados: null }
  }
  const minutos = minutos_por_episodio && minutos_por_episodio > 0 ? minutos_por_episodio : 5
  return {
    erro_inicio: null,
    erro_fim: null,
    dados: {
      comeco_inicio: a.inicios[ini.indice] ?? '',
      comeco_fim: a.inicios[fim.indice] ?? '',
      caracteres,
      episodios: Math.max(1, Math.ceil(caracteres / (minutos * CARACTERES_POR_MINUTO))),
    },
  }
}
