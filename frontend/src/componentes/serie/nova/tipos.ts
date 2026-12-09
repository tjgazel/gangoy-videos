// Valores do wizard "Nova série" (passos Ideia e Técnica), compartilhados entre a tela e os passos.
export type ModoDocumento = 'integral' | 'resumo' | 'inspiracao'
export type NivelResumo = 'essencial' | 'equilibrado' | 'detalhado'

export interface Ideia {
  titulo: string
  lore: string
  sementes: string[]
  documento: File | null
  pagina_inicio: string
  pagina_fim: string
  modo_documento?: ModoDocumento
  nivel_resumo?: NivelResumo
}

export interface Tecnica {
  modelo: string
  resolucao: '720p' | '1080p'
  estilo: string | null
  modo_video: 'ken_burns' | 'movimento'
  modelo_movimento: 'ltx' | 'wan'
  max_min_episodio: number
  visual: string | null
}

export type ModoVoz = 'narrado' | 'personagens'
