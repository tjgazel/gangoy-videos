// Formatação e rótulos da tela Referências (sem React).
import type { JobFila } from '@/stores/fila'
import type { FichaVideo, MarcoFicha, Referencia, VideoReferencia } from '@compartilhado/contratos/referencias'

export const TIPOS: Record<Referencia['tipo'], string> = { canal: 'Canal', video: 'Vídeo', arquivo: 'Arquivo local' }

export interface UiEstado {
  texto: string
  cor: 'grey' | 'info' | 'success' | 'error'
  icone: string
}
// Status sempre com texto, ícone e cor (design-estudio). Ícones por nome mdi (`icone_mdi`).
const ESTADOS: Record<string, UiEstado> = {
  listando: { texto: 'Listando', cor: 'info', icone: 'mdi-sync' },
  pronta: { texto: 'Pronta', cor: 'grey', icone: 'mdi-circle-outline' },
  estudando: { texto: 'Estudando', cor: 'info', icone: 'mdi-progress-clock' },
  estudada: { texto: 'Estudada', cor: 'success', icone: 'mdi-check-circle' },
  pendente: { texto: 'Pendente', cor: 'grey', icone: 'mdi-circle-outline' },
  estudado: { texto: 'Estudado', cor: 'success', icone: 'mdi-check-circle' },
  erro: { texto: 'Erro', cor: 'error', icone: 'mdi-alert-circle' },
}
export const ui_estado = (e: string): UiEstado => ESTADOS[e] ?? { texto: e, cor: 'grey', icone: 'mdi-circle-outline' }

export function mmss(s: number): string {
  const t = Math.max(0, Math.round(s))
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
export const num = (n: number) => Number(n.toFixed(1)).toLocaleString('pt-BR')
export const opcional = (n: number | null) => (n === null ? 'não medido' : num(n))
export const pct = (n: number | null) => (n === null ? 'não medido' : `${num(n)}%`)
export const palavras = (f: FichaVideo) =>
  !f.fala_medida || f.medidos.palavras_por_minuto === null ? 'fala não medida' : num(f.medidos.palavras_por_minuto)
export const marco = (m: MarcoFicha | null) => (m ? `${mmss(m.tempo_s)} — ${m.texto}` : '—')
export const sim_nao = (b: boolean | null) => (b === null ? 'indefinido' : b ? 'sim' : 'não')

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—')
// Só os 60 vídeos mais recentes ganham data (design D2); os demais, listados do mais recente ao mais
// antigo, são anteriores ao último datado.
export function data_video(r: Referencia, v: VideoReferencia): string {
  if (v.publicado_em) return data(v.publicado_em)
  const datas = r.videos.map((x) => x.publicado_em).filter((x): x is string => !!x).sort()
  return datas.length ? `antes de ${data(datas[0])}` : '—'
}

// Job `estudar_video` em execução de um vídeo da referência (referência `video:<ref>:<video>` na fila).
export const job_do_video = (jobs: JobFila[], ref_id: number | string, video_id: string): JobFila | undefined =>
  jobs.find((x) => x.referencia === `video:${ref_id}:${video_id}` && x.status === 'executando')

export const estudados = (r: Referencia) => r.videos.filter((v) => v.selecionado && v.estado === 'estudado').length
export const selecionados = (r: Referencia) => r.videos.filter((v) => v.selecionado).length
export const selecao_salva = (r: Referencia) => r.videos.filter((v) => v.selecionado).map((v) => v.video_id)
export function selecao_mudou(r: Referencia, selecao: string[]): boolean {
  const salva = selecao_salva(r)
  return salva.length !== selecao.length || salva.some((id) => !selecao.includes(id))
}
