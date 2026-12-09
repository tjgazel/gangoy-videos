// F2 · T-3 · Job render_imagem (spec: render-comfyui — Imagem): monta o
// workflow text2img, submete ao ComfyUI, aguarda a conclusão (polling de
// /history), baixa o PNG via /view e grava em
// projetos/<alias>/cena_<ordem>/imagem.png no workspace.
// Padrão da fila (F0 C-9, mesmo de gerar_enredo): Pendente → Executando →
// Concluído — cada transição emite SSE `job_atualizado`; na falha, "erro"
// com mensagem + sugestao em pt-BR. O ComfyUI é detectado, nunca iniciado.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { extrair_arquivo, enviar_prompt, aguardar } from '../comfyui/servico_comfyui'
import type { ManipuladorJob } from '../fila/ciclo_job'
import type { Relogio } from '../nucleo/relogio'
import { ErroOperacional } from '../nucleo/erros'
import { montar_workflow_imagem } from '../comfyui/workflow_comfyui'
import { pasta_cena } from '../nucleo/caminhos'
import { assinatura_imagem } from './assinatura_cena'

export interface DadosRenderImagem {
  alias: string
  ordem: number
  prompt: string                        // prompt positivo já montado (prompt_cena)
  negativo?: string                     // prompt negativo (padrão: vazio)
  seed: number
  checkpoint: string                    // .safetensors em models/checkpoints (já validado na rota)
  lora?: string | null                  // nome do .safetensors (null = sem LoRA)
  largura?: number                      // padrão 1344 (bucket SDXL 16:9)
  altura?: number                       // padrão 768
  workspace: string                     // raiz do workspace (configurável pelo usuário)
}

// executor-jobs · D-9 · Progresso estimado do ComfyUI: só o /history confirma o fim, então o
// tempo decorrido vira `min(90, 10 + 80 × decorrido / esperado)`, com 30 s esperados por imagem.
export const ESPERADO_IMAGEM_MS = 30_000

export function progresso_estimado(decorrido_ms: number, esperado_ms: number): number {
  return Math.min(90, 10 + (80 * decorrido_ms) / esperado_ms)
}

export interface DepsRenderImagem {
  url_comfyui: string
  relogio: Relogio
  // episodio-editavel 1.3: com o banco, o job grava `assinatura_imagem` da cena ao concluir.
  banco?: DatabaseSync
}

function ler_dados(parametros: unknown): DadosRenderImagem {
  const dados = parametros as Partial<DadosRenderImagem> | null
  if (
    !dados ||
    typeof dados.alias !== 'string' ||
    typeof dados.workspace !== 'string' ||
    typeof dados.ordem !== 'number' ||
    typeof dados.prompt !== 'string' ||
    typeof dados.seed !== 'number' ||
    typeof dados.checkpoint !== 'string'
  ) {
    throw new ErroOperacional(
      'O job de imagem não trouxe os dados da cena.',
      'Renderize a cena de novo pela etapa Cenas.',
    )
  }
  return dados as DadosRenderImagem
}

// executor-jobs · D-5/D-9 · Manipulador `render_imagem` (parâmetros: `DadosRenderImagem`).
// Etapas: "Na fila do ComfyUI" (5) → "Gerando imagem" (estimado, ≤ 90) → "Salvando arquivo" (95).
export function criar_manipulador_render_imagem(deps: DepsRenderImagem): ManipuladorJob {
  return async ({ job, parametros, signal, reportar }) => {
    const dados = ler_dados(parametros)
    const url_comfyui = deps.url_comfyui
    const workflow = montar_workflow_imagem({
      prompt: dados.prompt,
      negativo: dados.negativo ?? '',
      seed: dados.seed,
      checkpoint: dados.checkpoint,
      lora: dados.lora ?? null,
      largura: dados.largura ?? 1344,
      altura: dados.altura ?? 768,
    })

    reportar(5, 'Na fila do ComfyUI')
    const prompt_id = await enviar_prompt(workflow, url_comfyui)
    if (!prompt_id) {
      throw new ErroOperacional(
        'O ComfyUI não respondeu ao pedido de renderização.',
        `Confira o painel Ferramentas (ComfyUI deve estar aberto em ${url_comfyui}) e tente de novo.`,
      )
    }

    const resultado = await aguardar(prompt_id, url_comfyui, {
      signal,
      relogio: deps.relogio,
      ao_poll: (decorrido) => reportar(progresso_estimado(decorrido, ESPERADO_IMAGEM_MS), 'Gerando imagem'),
    })
    if (!resultado.concluido) {
      throw new ErroOperacional(
        `A renderização da imagem não foi concluída (status: ${resultado.status_str}).`,
        'Confira os logs do ComfyUI e a memória da GPU, e tente novamente.',
      )
    }

    const arquivo = extrair_arquivo(resultado.saidas)
    if (!arquivo) {
      throw new ErroOperacional(
        'O ComfyUI concluiu, mas não devolveu o arquivo da imagem.',
        'Verifique o workflow de geração de imagens no ComfyUI e tente novamente.',
      )
    }

    reportar(95, 'Salvando arquivo')
    const res = await fetch(
      `${url_comfyui}/view?filename=${encodeURIComponent(arquivo.filename)}` +
        `&subfolder=${encodeURIComponent(arquivo.subfolder)}&type=output`,
      { signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]) },
    )
    if (!res.ok) {
      throw new ErroOperacional(
        'Não foi possível baixar a imagem do ComfyUI.',
        'Verifique o espaço em disco na instalação do ComfyUI e tente novamente.',
      )
    }
    const bytes = Buffer.from(await res.arrayBuffer())
    // Cancelado durante o download: não grava a imagem.
    if (signal.aborted) return

    const pasta = pasta_cena(dados.workspace, dados.alias, dados.ordem)
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, 'imagem.png'), bytes)

    if (deps.banco && job.projeto_id) {
      const assinatura = assinatura_imagem({
        positivo: dados.prompt,
        negativo: dados.negativo ?? '',
        seed: dados.seed,
        checkpoint: dados.checkpoint,
        lora: dados.lora ?? null,
      })
      deps.banco
        .prepare('UPDATE cenas SET assinatura_imagem = ? WHERE projeto_id = ? AND ordem = ?')
        .run(assinatura, job.projeto_id, dados.ordem)
    }
  }
}
