// Kanban do projeto · decide a coluna de cada episódio (função pura, sem estado).
import type { Cena, EpisodioApi, EstadoRender, EstadoVoz } from '../../api'

export type ColunaKanban = 'planejado' | 'cenas' | 'midia' | 'video' | 'final' | 'concluido'

export const COLUNAS_KANBAN: Array<{ id: ColunaKanban; titulo: string }> = [
  { id: 'planejado', titulo: 'Planejado' },
  { id: 'cenas', titulo: 'Cenas' },
  { id: 'midia', titulo: 'Mídia' },
  { id: 'video', titulo: 'Vídeo' },
  { id: 'final', titulo: 'Final' },
  { id: 'concluido', titulo: 'Concluído' },
]

// Mesma regra do backend (montagem.audio_exigido): fala (ou descrição) não vazia exige áudio.
function voz_exigida(cena: Cena): boolean {
  return (cena.texto_fala ?? cena.descricao).trim() !== ''
}

function render_da_cena(estado: EstadoRender | null, ordem: number) {
  return estado?.cenas.find((c) => c.ordem === ordem)
}

function voz_da_cena(estado: EstadoVoz | null, ordem: number) {
  return estado?.cenas.find((c) => c.ordem === ordem)
}

function voz_pronta(cena: Cena, estado_voz: EstadoVoz | null): boolean {
  const v = voz_da_cena(estado_voz, cena.ordem)
  return !!v && v.audio && !v.desatualizada
}

function imagem_pronta(cena: Cena, estado_render: EstadoRender | null): boolean {
  const r = render_da_cena(estado_render, cena.ordem)
  return !!r && r.imagem && !r.imagem_desatualizada
}

function video_pronto(cena: Cena, estado_render: EstadoRender | null): boolean {
  const r = render_da_cena(estado_render, cena.ordem)
  return !!r && r.video && !r.video_desatualizado
}

export function coluna_do_episodio(
  ep: EpisodioApi,
  cenas_do_ep: Cena[],
  estado_render: EstadoRender | null,
  estado_voz: EstadoVoz | null,
  job_ativo?: boolean,
): ColunaKanban {
  if (ep.concluido) return 'concluido'
  if (ep.estado === 'andamento' || ep.estado === 'erro' || job_ativo) return 'cenas'
  if (cenas_do_ep.length === 0) return 'planejado'
  const falta_midia = cenas_do_ep.some(
    (c) => (voz_exigida(c) && !voz_pronta(c, estado_voz)) || !imagem_pronta(c, estado_render),
  )
  if (falta_midia) return 'midia'
  if (cenas_do_ep.some((c) => !video_pronto(c, estado_render))) return 'video'
  // Mídia toda em dia: com final ausente ou desatualizado, ou só faltando concluir, fica em 'final'.
  return 'final'
}

export function progresso_midia(
  cenas_do_ep: Cena[],
  estado_render: EstadoRender | null,
  estado_voz: EstadoVoz | null,
): { voz_prontas: number; voz_total: number; imagens_prontas: number; total: number } {
  const com_voz = cenas_do_ep.filter(voz_exigida)
  return {
    voz_prontas: com_voz.filter((c) => voz_pronta(c, estado_voz)).length,
    voz_total: com_voz.length,
    imagens_prontas: cenas_do_ep.filter((c) => imagem_pronta(c, estado_render)).length,
    total: cenas_do_ep.length,
  }
}
