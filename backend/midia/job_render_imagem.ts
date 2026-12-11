// F2 · T-3 · Job render_imagem (spec: render-comfyui — Imagem): monta o
// workflow text2img, submete ao ComfyUI, aguarda a conclusão (polling de
// /history), baixa o PNG via /view e grava em
// projetos/<alias>/cena_<ordem>/imagem.png no workspace.
// Padrão da fila (F0 C-9, mesmo de gerar_enredo): Pendente → Executando →
// Concluído — cada transição emite SSE `job_atualizado`; na falha, "erro"
// com mensagem + sugestao em pt-BR. O ComfyUI é detectado, nunca iniciado.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { enviar_imagem } from '../comfyui/servico_comfyui'
import { url_comfyui_do_job, type ManipuladorJob } from '../fila/ciclo_job'
import type { Relogio } from '../nucleo/relogio'
import { ErroOperacional } from '../nucleo/erros'
import { montar_workflow_imagem } from '../comfyui/workflow_comfyui'
import { pasta_cena, pasta_projeto } from '../nucleo/caminhos'
import type { ReferenciaCena } from './referencias_cena'
import { assinatura_imagem } from './assinatura_cena'
import { gerar_png_comfyui } from './gerar_png_comfyui'

export interface DadosRenderImagem {
  alias: string
  ordem: number
  prompt: string                        // prompt positivo já montado (prompt_cena)
  negativo?: string                     // prompt negativo (padrão: vazio)
  seed: number
  largura?: number                      // padrão 1280 (720p)
  altura?: number                       // padrão 720
  workspace: string                     // raiz do workspace (configurável pelo usuário)
  // referencias-visuais · 4.3 · referências da cena, na ordem da legenda do prompt (ausente = só texto).
  referencias?: ReferenciaCena[]
}

// executor-jobs · D-9 · O progresso estimado e o miolo enviar/esperar/baixar ficam em `gerar_png_comfyui.ts` (usado também
// pelo job de candidata de referência).
export { ESPERADO_IMAGEM_MS, progresso_estimado } from './gerar_png_comfyui'

export interface DepsRenderImagem {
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
    typeof dados.seed !== 'number'
  ) {
    throw new ErroOperacional(
      'O job de imagem não trouxe os dados da cena.',
      'Renderize a cena de novo pela etapa Cenas.',
    )
  }
  return dados as DadosRenderImagem
}

// referencias-visuais · 4.3 · Envia o `referencia.png` de cada ficha como `<alias>_ficha_<id>.png` e devolve os
// nomes para os `LoadImage`, na mesma ordem. Arquivo ausente ou envio recusado falham citando a ficha.
async function enviar_referencias(
  referencias: readonly ReferenciaCena[],
  dados: DadosRenderImagem,
  url_comfyui: string,
  signal: AbortSignal,
): Promise<string[]> {
  const nomes: string[] = []
  for (const ref of referencias) {
    const caminho = path.join(pasta_projeto(dados.workspace, dados.alias), 'fichas', ref.ficha_id, 'referencia.png')
    if (!existsSync(caminho)) {
      throw new ErroOperacional(
        `A imagem de referência de "${ref.nome}" não existe mais no disco.`,
        `Gere e aprove a referência de "${ref.nome}" de novo na etapa Personagens, ou remova-a, e renderize a cena outra vez.`,
      )
    }
    try {
      nomes.push(await enviar_imagem(caminho, `${dados.alias}_ficha_${ref.ficha_id}.png`, url_comfyui, signal))
    } catch (erro) {
      if (signal.aborted) throw erro
      throw new ErroOperacional(
        `Não foi possível enviar a referência de "${ref.nome}" ao ComfyUI.`,
        `Confira o painel Ferramentas (ComfyUI deve estar aberto em ${url_comfyui}) e tente de novo.`,
      )
    }
  }
  return nomes
}

// executor-jobs · D-5/D-9 · Manipulador `render_imagem` (parâmetros: `DadosRenderImagem`).
// Etapas: "Na fila do ComfyUI" (5) → "Gerando imagem" (estimado, ≤ 90) → "Salvando arquivo" (95).
export function criar_manipulador_render_imagem(deps: DepsRenderImagem): ManipuladorJob {
  return async (apoio) => {
    const { job, parametros, signal, reportar } = apoio
    const dados = ler_dados(parametros)
    // kits-e-motores · 3.6 (D8) · ComfyUI da placa gravada no job.
    const url_comfyui = url_comfyui_do_job(apoio)
    reportar(5, 'Na fila do ComfyUI')
    const referencias = dados.referencias ?? []
    const enviadas = await enviar_referencias(referencias, dados, url_comfyui, signal)
    const workflow = montar_workflow_imagem({
      prompt: dados.prompt,
      negativo: dados.negativo ?? '',
      seed: dados.seed,
      largura: dados.largura ?? 1280,
      altura: dados.altura ?? 720,
      referencias: enviadas,
    })

    const bytes = await gerar_png_comfyui(apoio, workflow, deps.relogio)
    // Cancelado durante o download: não grava a imagem.
    if (!bytes) return

    const pasta = pasta_cena(dados.workspace, dados.alias, dados.ordem)
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, 'imagem.png'), bytes)

    if (deps.banco && job.projeto_id) {
      const assinatura = assinatura_imagem({
        positivo: dados.prompt,
        negativo: dados.negativo ?? '',
        seed: dados.seed,
        referencias: (dados.referencias ?? []).map((r) => ({ assinatura: r.assinatura, aprovada_em: r.aprovada_em })),
      })
      deps.banco
        .prepare('UPDATE cenas SET assinatura_imagem = ? WHERE projeto_id = ? AND ordem = ?')
        .run(assinatura, job.projeto_id, dados.ordem)
    }
  }
}
