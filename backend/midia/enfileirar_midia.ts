// episodio-editavel · 2.4 · Enfileiramento de imagem e voz de UMA cena, reutilizado pelas rotas de
// render, de voz e de mídia do episódio. Referências: `imagem:<id>:cena_<n>` e `voz:<id>:cena_<n>`.
import type { DatabaseSync } from 'node:sqlite'
import type { ExecutorJobs } from '../fila/executor_jobs'
import type { PrioridadeJob } from '../fila/fila_jobs'
import type { Projeto } from '../projetos/projetos'
import { prompt_da_cena } from './prompt_cena'
import { assegurar_vozes } from '../voz/pendencias_voz'

export type JobEnfileirado = { id: string; referencia: string }

// Job `render_imagem` com o prompt montado a partir da cena e dos personagens (o grafo lê o FLUX.2 klein do
// catálogo: o job não leva modelo nem LoRA). O vídeo da cena é enfileirado ao fim da imagem, com sucesso, pelo encadeamento de `manipuladores_jobs.ts`.
export function enfileirar_imagem_cena(
  banco: DatabaseSync,
  executor: ExecutorJobs,
  projeto: Projeto,
  ordem: number,
  prioridade: PrioridadeJob,
  workspace: string,
  encadear_video = true,
): JobEnfileirado {
  const montado = prompt_da_cena(banco, projeto, ordem)
  const referencia = `imagem:${projeto.id}:cena_${ordem}`
  const job = executor.enfileirar({
    nome: 'render_imagem',
    prioridade,
    projeto_id: projeto.id,
    referencia,
    parametros: {
      alias: projeto.alias,
      ordem,
      prompt: montado.positivo,
      negativo: montado.negativo,
      seed: montado.seed,
      largura: montado.largura,
      altura: montado.altura,
      workspace,
      // referencias-visuais · 4.3 · só enviado com referência: o job envia as imagens e grava a mesma assinatura.
      ...(montado.referencias.length > 0 ? { referencias: montado.referencias } : {}),
      // `false`: a imagem não enfileira o vídeo ao concluir (só enviado quando desligado).
      ...(encadear_video ? {} : { encadear_video: false }),
    },
  })
  return { id: job.id, referencia }
}

// Job `sintetizar_voz` da cena. voz-exclusiva-personagem · D2 · 409 antes de enfileirar se algum
// personagem estiver sem voz no modo "personagens".
export function enfileirar_voz_cena(
  banco: DatabaseSync,
  executor: ExecutorJobs,
  projeto_id: string,
  ordem: number,
  prioridade: PrioridadeJob,
  workspace: string,
): JobEnfileirado {
  assegurar_vozes(banco, projeto_id)
  const referencia = `voz:${projeto_id}:cena_${ordem}`
  const job = executor.enfileirar({
    nome: 'sintetizar_voz',
    prioridade,
    projeto_id,
    referencia,
    parametros: { projeto_id, ordem, workspace },
  })
  return { id: job.id, referencia }
}
