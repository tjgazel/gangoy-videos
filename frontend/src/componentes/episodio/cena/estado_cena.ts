// Regras puras do card de cena: estado das mídias, selo único e opções de duração/falante.
export type EstadoMidia = 'pronta' | 'pendente' | 'desatualizada' | 'gerando' | 'sem_fala'
export type TipoGeracao = 'voz' | 'imagem' | 'video'
export interface EstadoMidias { voz: EstadoMidia; imagem: EstadoMidia; video: EstadoMidia }

// Selo único da cena: erro > gerando > desatualizada > falta gerar > pronta.
export type Selo = 'erro' | 'gerando' | 'desatualizada' | 'falta' | 'pronta'

export function selo_da_cena(estado: EstadoMidias, erro?: string | null): Selo {
  const todos = Object.values(estado)
  if (erro) return 'erro'
  if (todos.includes('gerando')) return 'gerando'
  if (todos.includes('desatualizada')) return 'desatualizada'
  if (todos.includes('pendente')) return 'falta'
  return 'pronta'
}

// Cores só por tokens do tema.
export const CLASSE_SELO: Record<Selo, string> = {
  erro: 'bg-destructive/15 text-destructive',
  gerando: 'bg-info/15 text-info',
  desatualizada: 'bg-aviso/15 text-aviso',
  falta: 'bg-muted text-muted-foreground',
  pronta: 'bg-sucesso/15 text-sucesso',
}

export function rotulo_do_selo(selo: Selo, erro?: string | null, progresso?: number | null): string {
  if (selo === 'erro') return `Erro: ${erro}`
  if (selo === 'gerando') return progresso != null ? `Gerando ${Math.round(progresso)}%` : 'Gerando…'
  return { desatualizada: 'Desatualizada', falta: 'Falta gerar', pronta: 'Pronta' }[selo]
}

export function opcoes_de_duracao(atual: number, min = 3, max = 6): number[] {
  const base = Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i)
  return base.includes(atual) ? base : [...base, atual].sort((a, b) => a - b)
}

export function opcoes_de_falante(falantes: string[], atual: string): string[] {
  return falantes.includes(atual) ? falantes : [...falantes, atual]
}
