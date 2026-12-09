// video-ken-burns · D-5 · Enfileira o job `render_video` de uma cena (usado pelas rotas de vídeo e
// pelo encadeamento ao fim do job de imagem). Chave de referência: `video:<projeto_id>:cena_<ordem>`.
import type { DatabaseSync } from 'node:sqlite'
import type { ExecutorJobs } from '../fila/executor_jobs'
import type { PrioridadeJob } from '../fila/fila_jobs'
import type { Projeto } from '../projetos/projetos'
import { computar_seed_cena } from '../roteiro/enredo'
import type { ParametrosRenderVideo } from './job_video_ken_burns'
import { prompt_da_cena } from './prompt_cena'
import { assegurar_vozes } from '../voz/pendencias_voz'
import { obter_config } from '../nucleo/banco'
import { NEGATIVO_MOVIMENTO, RESOLUCOES_LTX, RESOLUCAO_LTX_PADRAO } from '../comfyui/workflow_movimento'

// movimento-real-comfyui · D12 · sufixo fixo do prompt de movimento.
export const SUFIXO_MOVIMENTO = 'subtle natural motion, gentle camera movement'

export function enfileirar_video_cena(
  banco: DatabaseSync,
  executor: ExecutorJobs,
  projeto: Projeto,
  ordem: number,
  prioridade: PrioridadeJob,
  workspace: string,
  duracao_s?: number,                   // pedido explícito: vence a duração da cena
): { id: string; referencia: string } {
  // voz-exclusiva-personagem · D2 · 409 antes de enfileirar se algum personagem estiver sem voz.
  assegurar_vozes(banco, projeto.id)
  const linha = banco
    .prepare('SELECT seed, duracao_s, prompt_movimento FROM cenas WHERE projeto_id = ? AND ordem = ?')
    .get(projeto.id, ordem) as { seed?: string | null; duracao_s?: number | null; prompt_movimento?: string | null } | undefined
  const seed = linha?.seed && linha.seed.length >= 12 ? linha.seed : computar_seed_cena(projeto.id, ordem)
  const referencia = `video:${projeto.id}:cena_${ordem}`
  const parametros: ParametrosRenderVideo = {
    alias: projeto.alias,
    ordem,
    workspace,
    seed,
    // projetos-e-cast · pedido > duração da cena > duração do projeto
    duracao_cena_s: duracao_s ?? linha?.duracao_s ?? projeto.duracao_cena_s,
    resolucao: projeto.resolucao,
    modo: projeto.modo_video,
  }
  // movimento-real-comfyui · D2 · modo `movimento` → job próprio (GPU do ComfyUI), mesma referência.
  if (projeto.modo_video === 'movimento') {
    const montado = prompt_da_cena(banco, projeto, ordem)
    const movimento = (linha?.prompt_movimento ?? '').trim()
    const bruta = obter_config(banco, 'movimento_ltx_resolucao') ?? ''
    const resolucao_ltx = (RESOLUCOES_LTX as readonly string[]).includes(bruta) ? bruta : RESOLUCAO_LTX_PADRAO
    const job = executor.enfileirar({
      nome: 'render_movimento',
      prioridade,
      projeto_id: projeto.id,
      referencia,
      parametros: {
        ...parametros,
        modelo: projeto.modelo_movimento,
        prompt: movimento !== '' ? `${movimento}, ${montado.positivo}` : `${montado.positivo}, ${SUFIXO_MOVIMENTO}`,
        negativo: NEGATIVO_MOVIMENTO,
        resolucao_ltx,
        fallback_ken_burns: projeto.fallback_ken_burns,
      },
    })
    return { id: job.id, referencia }
  }
  const job = executor.enfileirar({
    nome: 'render_video',
    prioridade,
    projeto_id: projeto.id,
    referencia,
    parametros,
  })
  return { id: job.id, referencia }
}
