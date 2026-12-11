// referencias-visuais · 3.3 (D5) · Job `render_referencia`: uma candidata de referência de uma ficha. Gera a imagem
// pelo grafo do klein sem referências, no tamanho do tipo, grava `fichas/<ficha_id>/candidata_<n>.png` e a linha
// da candidata. Grupo do ComfyUI; referência do job: `ref_visual:<ficha_id>:<indice>`.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { montar_workflow_imagem } from '../comfyui/workflow_comfyui'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { pasta_ficha } from '../nucleo/caminhos'
import { ErroOperacional } from '../nucleo/erros'
import type { Relogio } from '../nucleo/relogio'
import { nome_candidata } from '../personagens/referencia_ficha'
import { gerar_png_comfyui } from './gerar_png_comfyui'

export interface DadosRenderReferencia {
  ficha_id: string
  alias: string
  workspace: string
  indice: number                        // 1 a 4
  prompt: string
  negativo?: string
  seed: number
  largura: number
  altura: number
  assinatura: string                    // `assinatura_candidata` do prompt que gerou a imagem
}

export interface DepsRenderReferencia {
  relogio: Relogio
  banco: DatabaseSync
}

function ler_dados(parametros: unknown): DadosRenderReferencia {
  const d = parametros as Partial<DadosRenderReferencia> | null
  if (
    !d ||
    typeof d.ficha_id !== 'string' ||
    typeof d.alias !== 'string' ||
    typeof d.workspace !== 'string' ||
    typeof d.prompt !== 'string' ||
    typeof d.assinatura !== 'string' ||
    typeof d.seed !== 'number' ||
    typeof d.largura !== 'number' ||
    typeof d.altura !== 'number' ||
    !Number.isInteger(d.indice) ||
    (d.indice as number) < 1 ||
    (d.indice as number) > 4
  ) {
    throw new ErroOperacional(
      'O job de referência não trouxe os dados da ficha.',
      'Peça as candidatas de novo pela etapa Personagens.',
    )
  }
  return d as DadosRenderReferencia
}

export function criar_manipulador_render_referencia(deps: DepsRenderReferencia): ManipuladorJob {
  return async (apoio) => {
    const dados = ler_dados(apoio.parametros)
    apoio.reportar(5, 'Na fila do ComfyUI')
    const workflow = montar_workflow_imagem({
      prompt: dados.prompt,
      negativo: dados.negativo ?? '',
      seed: dados.seed,
      largura: dados.largura,
      altura: dados.altura,
    })
    const bytes = await gerar_png_comfyui(apoio, workflow, deps.relogio)
    // Cancelado: não grava. Ficha apagada durante a geração: nada a gravar.
    if (!bytes || apoio.signal.aborted) return
    if (!deps.banco.prepare('SELECT 1 FROM personagens WHERE id = ?').get(dados.ficha_id)) return

    const pasta = pasta_ficha(dados.workspace, dados.alias, dados.ficha_id)
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, nome_candidata(dados.indice)), bytes)
    deps.banco
      .prepare('INSERT OR REPLACE INTO candidatas_referencia (personagem_id, indice, assinatura, seed, criada_em) VALUES (?, ?, ?, ?, ?)')
      .run(dados.ficha_id, dados.indice, dados.assinatura, String(dados.seed), Date.now())
  }
}
