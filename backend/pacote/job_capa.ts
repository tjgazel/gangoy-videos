// pacote-publicacao · 4.3 · D7 · Jobs da capa do episódio.
//  - `render_capa` (recurso ComfyUI, como `render_imagem`): gera o fundo 1280×720 e, em seguida, compõe.
//  - `compor_capa` (sem GPU): só recompõe `capa.jpg` a partir do `capa_fundo.png` existente.
// Os dois gravam `pacotes.capa_assinatura` ao concluir. O logo do canal (`marca.logo`, relativo ao workspace)
// é copiado para a pasta do episódio, a única que o render serve.
import { copyFileSync, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { MarcaCanal } from '../../compartilhado/contratos/canal'
import { aguardar, enviar_prompt, extrair_arquivo } from '../comfyui/servico_comfyui'
import { montar_workflow_imagem } from '../comfyui/workflow_comfyui'
import { url_comfyui_do_job, type ManipuladorJob } from '../fila/ciclo_job'
import { ErroOperacional } from '../nucleo/erros'
import { pasta_episodio } from '../nucleo/caminhos'
import type { Relogio } from '../nucleo/relogio'
import { renderizar_capa, type OpcoesCapa } from '../montagem/renderizador_capa'
import { ESPERADO_IMAGEM_MS, progresso_estimado } from '../midia/job_render_imagem'
import { assinatura_capa, NEGATIVO_CAPA, prompt_fundo_capa, semente_capa } from './capa_pacote'

export interface DadosJobCapa {
  alias: string
  numero: number
  workspace: string
  capa_prompt: string
  capa_texto: string
  variacao: number
  estilo_visual: string | null
  marca: MarcaCanal
}

export interface DepsJobCapa {
  banco: DatabaseSync
  renderizar?: (opcoes: OpcoesCapa) => Promise<void>
}
export interface DepsRenderCapa extends DepsJobCapa {
  relogio: Relogio
}

const FUNDO = 'capa_fundo.png'
const CAPA = 'capa.jpg'

function ler_dados(parametros: unknown): DadosJobCapa {
  const d = parametros as Partial<DadosJobCapa> | null
  if (!d || typeof d.alias !== 'string' || typeof d.workspace !== 'string' || typeof d.numero !== 'number'
    || typeof d.capa_prompt !== 'string' || typeof d.capa_texto !== 'string' || typeof d.variacao !== 'number' || !d.marca) {
    throw new ErroOperacional('O job da capa não trouxe os dados do episódio.', 'Gere a capa de novo pela seção Pacote.')
  }
  return { ...d, estilo_visual: d.estilo_visual ?? null } as DadosJobCapa
}

/** Copia o logo do canal para a pasta de mídia; devolve o nome relativo ou null (sem logo ou arquivo sumido). */
function copiar_logo(dados: DadosJobCapa, pasta: string): string | null {
  if (!dados.marca.logo) return null
  const origem = path.resolve(dados.workspace, dados.marca.logo)
  if (!existsSync(origem)) return null
  const nome = `capa_logo${path.extname(origem)}`
  copyFileSync(origem, path.join(pasta, nome))
  return nome
}

async function compor(dados: DadosJobCapa, pasta: string, banco: DatabaseSync, projeto_id: string | null,
  renderizar: (opcoes: OpcoesCapa) => Promise<void>): Promise<void> {
  const temporario = path.join(pasta, 'capa.tmp.jpg')
  await renderizar({
    texto: dados.capa_texto, marca: dados.marca, pasta_midia: pasta, fundo: FUNDO, logo: copiar_logo(dados, pasta), saida: temporario,
  })
  renameSync(temporario, path.join(pasta, CAPA))
  if (projeto_id) {
    const assinatura = assinatura_capa({ prompt: dados.capa_prompt, variacao: dados.variacao, texto: dados.capa_texto, marca: dados.marca })
    banco.prepare('UPDATE pacotes SET capa_assinatura = ? WHERE projeto_id = ? AND numero = ?').run(assinatura, projeto_id, dados.numero)
  }
}

// Etapas: "Na fila do ComfyUI" (5) → "Gerando o fundo" (estimado, ≤ 90) → "Salvando arquivo" (92) → "Compondo a capa" (95).
export function criar_manipulador_render_capa(deps: DepsRenderCapa): ManipuladorJob {
  const renderizar = deps.renderizar ?? ((o: OpcoesCapa) => renderizar_capa(o))
  return async (apoio) => {
    const { job, parametros, signal, reportar } = apoio
    const dados = ler_dados(parametros)
    const url_comfyui = url_comfyui_do_job(apoio)
    const workflow = montar_workflow_imagem({
      prompt: prompt_fundo_capa(dados.capa_prompt, dados.estilo_visual),
      negativo: NEGATIVO_CAPA,
      seed: semente_capa(job.projeto_id ?? dados.alias, dados.numero, dados.variacao),
      largura: 1280,
      altura: 720,
    })
    reportar(5, 'Na fila do ComfyUI')
    const prompt_id = await enviar_prompt(workflow, url_comfyui)
    if (!prompt_id) {
      throw new ErroOperacional('O ComfyUI não respondeu ao pedido da capa.', `Confira o painel Ferramentas (ComfyUI deve estar aberto em ${url_comfyui}) e tente de novo.`)
    }
    const resultado = await aguardar(prompt_id, url_comfyui, {
      signal, relogio: deps.relogio,
      ao_poll: (decorrido) => reportar(progresso_estimado(decorrido, ESPERADO_IMAGEM_MS), 'Gerando o fundo'),
    })
    if (!resultado.concluido) {
      throw new ErroOperacional(`A geração do fundo da capa não foi concluída (status: ${resultado.status_str}).`, 'Confira os logs do ComfyUI e a memória da GPU, e tente novamente.')
    }
    const arquivo = extrair_arquivo(resultado.saidas)
    if (!arquivo) {
      throw new ErroOperacional('O ComfyUI concluiu, mas não devolveu a imagem do fundo.', 'Verifique o workflow de geração de imagens no ComfyUI e tente novamente.')
    }
    reportar(92, 'Salvando arquivo')
    const res = await fetch(
      `${url_comfyui}/view?filename=${encodeURIComponent(arquivo.filename)}&subfolder=${encodeURIComponent(arquivo.subfolder)}&type=output`,
      { signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]) },
    )
    if (!res.ok) throw new ErroOperacional('Não foi possível baixar o fundo da capa do ComfyUI.', 'Verifique o espaço em disco na instalação do ComfyUI e tente novamente.')
    const bytes = Buffer.from(await res.arrayBuffer())
    if (signal.aborted) return
    const pasta = pasta_episodio(dados.workspace, dados.alias, dados.numero)
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, FUNDO), bytes)
    reportar(95, 'Compondo a capa')
    await compor(dados, pasta, deps.banco, job.projeto_id, renderizar)
  }
}

export function criar_manipulador_compor_capa(deps: DepsJobCapa): ManipuladorJob {
  const renderizar = deps.renderizar ?? ((o: OpcoesCapa) => renderizar_capa(o))
  return async ({ job, parametros, reportar }) => {
    const dados = ler_dados(parametros)
    const pasta = pasta_episodio(dados.workspace, dados.alias, dados.numero)
    if (!existsSync(path.join(pasta, FUNDO))) {
      throw new ErroOperacional('A capa ainda não tem um fundo.', 'Gere a capa com imagem primeiro.', 409)
    }
    reportar(10, 'Compondo a capa')
    await compor(dados, pasta, deps.banco, job.projeto_id, renderizar)
  }
}
