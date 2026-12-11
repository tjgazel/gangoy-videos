// referencias-visuais · 4.1 (D7) · Escolha pura das referências que a imagem da cena consulta.
// Sem I/O: recebe as fichas já lidas e devolve as referências aprovadas, na ordem das imagens enviadas.

export const MAX_REFERENCIAS = 4

export type TipoFichaReferencia = 'personagem' | 'objeto' | 'cenario'

export interface FichaReferencia {
  id?: string
  nome: string
  tipo?: TipoFichaReferencia
  // Colunas da migração 008: a ficha tem referência aprovada quando as duas estão preenchidas.
  referencia_assinatura?: string | null
  referencia_aprovada_em?: number | null
}

export interface ReferenciaCena {
  ficha_id: string
  nome: string
  tipo: TipoFichaReferencia
  assinatura: string
  aprovada_em: number
}

export interface EntradaReferencias {
  // Personagens e objetos presentes, na ordem de criação (o cenário vai à parte).
  presentes: readonly FichaReferencia[]
  cenario: FichaReferencia | null
  // Id da ficha do personagem que fala (vai primeiro); null sem falante entre os presentes.
  falante_id: string | null
}

export interface SaidaReferencias {
  referencias: ReferenciaCena[]
  // Nomes das fichas consultadas pela cena (presentes e cenário) sem referência aprovada.
  sem_referencia: string[]
}

function como_referencia(f: FichaReferencia): ReferenciaCena | null {
  if (!f.id || !f.referencia_assinatura || f.referencia_aprovada_em == null) return null
  return { ficha_id: f.id, nome: f.nome, tipo: f.tipo ?? 'personagem', assinatura: f.referencia_assinatura, aprovada_em: f.referencia_aprovada_em }
}

// Ordem: falante → outros personagens → cenário → objetos; as que passam de MAX_REFERENCIAS ficam só no texto.
export function escolher_referencias(entrada: EntradaReferencias): SaidaReferencias {
  const tipo = (f: FichaReferencia): TipoFichaReferencia => f.tipo ?? 'personagem'
  const personagens = entrada.presentes.filter((f) => tipo(f) === 'personagem')
  const falante = entrada.falante_id ? personagens.find((f) => f.id === entrada.falante_id) : undefined
  const ordem: FichaReferencia[] = [
    ...(falante ? [falante] : []),
    ...personagens.filter((f) => f !== falante),
    ...(entrada.cenario ? [entrada.cenario] : []),
    ...entrada.presentes.filter((f) => tipo(f) === 'objeto'),
  ]
  const referencias: ReferenciaCena[] = []
  const sem_referencia: string[] = []
  for (const ficha of ordem) {
    const r = como_referencia(ficha)
    if (r) referencias.push(r)
    else sem_referencia.push(ficha.nome)
  }
  return { referencias: referencias.slice(0, MAX_REFERENCIAS), sem_referencia }
}

const ROTULO: Record<TipoFichaReferencia, string> = { personagem: 'the character', objeto: 'the object', cenario: 'the location' }

// Frase em inglês que abre o positivo: o que é cada imagem, na ordem em que são enviadas.
export function legenda_referencias(referencias: readonly ReferenciaCena[]): string {
  if (referencias.length === 0) return ''
  const itens = referencias.map((r, i) => `image ${i + 1} is ${ROTULO[r.tipo]} ${r.nome}`)
  const plural = referencias.length > 1 ? 'their appearance' : 'its appearance'
  return `Reference images: ${itens.join('; ')}. Keep ${plural} exactly as in the reference${referencias.length > 1 ? 's' : ''}.`
}
