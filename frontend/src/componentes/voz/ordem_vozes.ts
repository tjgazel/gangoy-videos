// vozes-femininas · D6 · Lista do seletor de voz: filtra pelo gênero do personagem e põe as vozes
// em português e as misturas (prefixo "p") primeiro, mantendo a ordem original em cada grupo.
import type { FaixaEtaria, Voz } from '../../api'

export type GeneroSeletor = 'feminino' | 'masculino' | null | undefined

// `faixa` undefined = sem agrupar por faixa; null = adulto (D5/D6).
export function vozes_do_seletor(
  vozes: Voz[],
  genero: GeneroSeletor,
  selecionada: string | null | undefined,
  faixa?: FaixaEtaria | null,
): Voz[] {
  // A voz já selecionada fica mesmo sendo de outro gênero, para o campo não ficar vazio.
  const visiveis = genero ? vozes.filter((v) => v.genero === genero || v.id === selecionada) : vozes
  const ordenar = (l: Voz[]): Voz[] => [...l.filter((v) => v.id.startsWith('p')), ...l.filter((v) => !v.id.startsWith('p'))]
  if (faixa === undefined) return ordenar(visiveis)
  const alvo = faixa ?? 'adulto'
  const do_grupo = (v: Voz): boolean => (!genero || v.genero === genero) && (v.faixa_etaria ?? 'adulto') === alvo
  return [...ordenar(visiveis.filter(do_grupo)), ...ordenar(visiveis.filter((v) => !do_grupo(v)))]
}

// D7: origem da voz pela 1ª letra do id do Kokoro; misturas (com "+") têm etiqueta própria.
export type TipoOrigem = 'original' | 'mistura' | 'estrangeira'
const IDIOMAS: Record<string, string> = {
  a: 'Inglês EUA', b: 'Inglês UK', e: 'Espanhol', f: 'Francês',
  h: 'Hindi', i: 'Italiano', j: 'Japonês', z: 'Chinês',
}

export function origem_da_voz(id: string): { texto: string; tipo: TipoOrigem } {
  // vozes-por-idade: o sufixo de ajuste (`@tom+3`) não conta; mistura é só o `+` seguido de letra.
  const base = id.split('@')[0]
  if (/\+(?![0-9])/.test(base)) return { texto: 'Mistura pt', tipo: 'mistura' }
  const letra = id.charAt(0)
  if (letra === 'p') return { texto: 'Português', tipo: 'original' }
  return { texto: IDIOMAS[letra] ?? 'Outro idioma', tipo: 'estrangeira' }
}
