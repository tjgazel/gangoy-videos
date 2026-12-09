// episodio-editavel · 1.5 · Plano de mídia por cena (voz, imagem, vídeo), compartilhado pelas rotas
// de mídia do episódio e da cena: decide o que falta ou está desatualizado e enfileira em ordem.
import type { DatabaseSync } from 'node:sqlite'
import type { Cena } from '../roteiro/enredo'
import type { Projeto } from '../projetos/projetos'
import type { ExecutorJobs } from '../fila/executor_jobs'
import { enfileirar_imagem_cena, enfileirar_voz_cena, type JobEnfileirado } from './enfileirar_midia'
import { enfileirar_video_cena } from './enfileirar_video'
import { resolver_pesos_render, type DepsModelos } from '../modelos/catalogo_modelos'
import { audio_exigido } from '../montagem/montagem'
import { estado_render_cenas, estado_voz_cenas } from '../projetos/servico_estado_projeto'
import { exigir_ingles } from '../traducao/traduzir_prompts'
import { assegurar_vozes } from '../voz/pendencias_voz'

export type TipoMidia = 'voz' | 'imagem' | 'video'

export interface OpcoesPlanoMidia {
  banco: DatabaseSync
  executor: ExecutorJobs
  projeto: Projeto
  workspace: string
  deps_modelos?: DepsModelos
  cenas: Cena[]
  tipos?: ReadonlySet<TipoMidia>
  // Refaz voz (se a cena exige áudio) e imagem mesmo em dia; o vídeo segue encadeado após a imagem.
  refazer?: boolean
}

// Decide, por cena, o que falta ou está desatualizado (sem enfileirar nada).
function planejar_midia(o: OpcoesPlanoMidia): { ordem: number; fazer_voz: boolean; fazer_imagem: boolean; fazer_video: boolean }[] {
  const { banco, projeto, workspace, cenas } = o
  const tipos = o.tipos ?? new Set<TipoMidia>(['voz', 'imagem', 'video'])
  const voz = estado_voz_cenas(banco, projeto, workspace)
  const render = estado_render_cenas(projeto, workspace, banco, o.deps_modelos ?? {})
  return cenas.map((c) => {
    const v = voz.find((e) => e.ordem === c.ordem)
    const r = render.find((e) => e.ordem === c.ordem)
    const imagem_pendente = !!o.refazer || !r?.imagem || !!r.imagem_desatualizada
    const fazer_voz = tipos.has('voz') && audio_exigido(c) && (!!o.refazer || !v?.audio || !!v.desatualizada)
    const fazer_imagem = tipos.has('imagem') && imagem_pendente
    // Vídeo: imagem em dia (não só "não vai gerar") e vídeo ausente ou desatualizado.
    const fazer_video = tipos.has('video') && !imagem_pendente && (!r?.video || !!r.video_desatualizado)
    return { ordem: c.ordem, fazer_voz, fazer_imagem, fazer_video }
  })
}

// Decide e enfileira (voz → imagem, com vídeo ao fim → vídeo já, se a imagem está em dia).
// Pode lançar o 409 (sem inglês) e o 422 (sem checkpoint) antes de enfileirar qualquer job.
export function enfileirar_plano_midia(o: OpcoesPlanoMidia): JobEnfileirado[] {
  const { banco, executor, projeto, workspace } = o
  const tipos = o.tipos ?? new Set<TipoMidia>(['voz', 'imagem', 'video'])
  const plano = planejar_midia(o)
  // voz-exclusiva-personagem · D2 · voz, vídeo ou imagem que encadeia o vídeo sem voz de personagem → 409
  // antes de qualquer job; só imagens (sem vídeo encadeado) continuam liberadas.
  if (plano.some((p) => p.fazer_voz || p.fazer_video || (p.fazer_imagem && tipos.has('video')))) assegurar_vozes(banco, projeto.id)
  // tarefa 1.9 · antes de qualquer job: imagem (ou vídeo de movimento) sem o inglês → 409.
  for (const p of plano) {
    if (p.fazer_imagem) exigir_ingles(banco, projeto.id, p.ordem)
    else if (p.fazer_video && projeto.modo_video === 'movimento') exigir_ingles(banco, projeto.id, p.ordem, true)
  }
  // Pesos só quando há imagem a gerar: sem checkpoint, o 422 de `resolver_pesos_render` sobe daqui.
  const pesos = plano.some((p) => p.fazer_imagem)
    ? resolver_pesos_render({ checkpoint: projeto.checkpoint, estilo: projeto.estilo ?? null }, o.deps_modelos)
    : null
  const jobs: JobEnfileirado[] = []
  for (const p of plano) {
    if (p.fazer_voz) jobs.push(enfileirar_voz_cena(banco, executor, projeto.id, p.ordem, 'batch', workspace))
    if (p.fazer_imagem && pesos) {
      jobs.push(enfileirar_imagem_cena(banco, executor, projeto, p.ordem, pesos, 'batch', workspace, tipos.has('video')))
    }
    if (p.fazer_video) jobs.push(enfileirar_video_cena(banco, executor, projeto, p.ordem, 'batch', workspace))
  }
  return jobs
}
