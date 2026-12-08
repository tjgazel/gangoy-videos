// imagem-real-por-cena · D11 · Rotas de render: validam de forma síncrona (404/400/422) e
// enfileiram o job `render_imagem` por cena. video-ken-burns · D-5: ao concluir a imagem, o
// manipulador encadeia o `render_video` (modo `ken_burns`); as rotas de vídeo abaixo geram só os
// vídeos (por cena ou pendentes). Respondem 202 `{ jobs: [{ id, referencia }] }`. O prompt, o seed e
// o negativo vêm de `prompt_da_cena`; o checkpoint e o LoRA são conferidos por
// `resolver_pesos_render` antes do 202. "Renderizar tudo" é batch; cena avulsa é interativa.
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import type { ExecutorJobs } from '../modulos/executor_jobs'
import type { PrioridadeJob } from '../modulos/fila_jobs'
import { obter_projeto, type Projeto } from '../modulos/projetos'
import { resolver_pesos_render, type DepsModelos, type PesosRender } from '../modulos/catalogo_modelos'
import { ErroOperacional } from '../modulos/erros'
import { enfileirar_imagem_cena, type JobEnfileirado } from '../modulos/enfileirar_midia'
import { enfileirar_video_cena } from '../modulos/enfileirar_video'
import { garantir_pesos_movimento } from '../modulos/pacotes_movimento'
import { exigir_ingles } from '../modulos/traduzir_prompts'
import { pasta_cena } from '../caminhos'

export interface ContextoRotasRender {
  banco: DatabaseSync
  executor: ExecutorJobs
  resolver_workspace: () => string
  deps_modelos?: DepsModelos
}

// Corpo opcional de render:
//  - estilo: ausente → usa o estilo do projeto; null/'' → sem LoRA;
//    string → aquele LoRA. Qualquer outra coisa → 400.
//  - duracao_s: ausente → duração do projeto; inteiro 3-6 → o próprio; senão → 400.
type OpcRender = { estilo: string | null | undefined; duracao_s: number | undefined }

function ler_opcoes_render(body: unknown): OpcRender | { erro: string } {
  const opcoes = (body ?? {}) as Record<string, unknown>

  let estilo: string | null | undefined
  if (opcoes.estilo === undefined) {
    estilo = undefined
  } else if (opcoes.estilo === null || opcoes.estilo === '') {
    estilo = null
  } else if (typeof opcoes.estilo === 'string' && opcoes.estilo.trim()) {
    estilo = opcoes.estilo.trim()
  } else {
    return { erro: 'estilo inválido: use o nome do arquivo do LoRA, "" ou null (renderizar sem LoRA).' }
  }

  let duracao_s: number | undefined
  if (opcoes.duracao_s !== undefined) {
    const d = opcoes.duracao_s
    if (typeof d !== 'number' || !Number.isInteger(d) || d < 3 || d > 6) {
      return { erro: 'duracao_s inválida: deve ser inteiro entre 3 e 6 segundos.' }
    }
    duracao_s = d
  }

  return { estilo, duracao_s }
}

export function registrar_rotas_render(app: Express, ctx: ContextoRotasRender): void {
  const { banco, executor, resolver_workspace, deps_modelos } = ctx

  // Enfileira só a imagem da cena (D11), com o prompt montado a partir da cena e dos personagens.
  function enfileirar_cena(
    projeto: Projeto,
    ordem: number,
    pesos: PesosRender,
    prioridade: PrioridadeJob,
    workspace: string,
  ): JobEnfileirado[] {
    return [enfileirar_imagem_cena(banco, executor, projeto, ordem, pesos, prioridade, workspace)]
  }

  // Render de UMA cena (spec render-comfyui): imagem + vídeo, interativo.
  app.post('/api/render/:id/cena/:ordem', (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    const ordem = Number(req.params.ordem)
    if (!Number.isInteger(ordem) || ordem < 1 || ordem > projeto.num_cenas) {
      res.status(400).json({ erro: `Cena inválida: use um número entre 1 e ${projeto.num_cenas}.` })
      return
    }
    const opcoes = ler_opcoes_render(req.body)
    if ('erro' in opcoes) {
      res.status(400).json({ erro: opcoes.erro })
      return
    }
    exigir_ingles(banco, projeto.id, ordem)
    const estilo = opcoes.estilo === undefined ? (projeto.estilo ?? null) : opcoes.estilo
    // Lança ErroOperacional (422) antes do 202 se o checkpoint ou o LoRA não estiverem instalados.
    const pesos = resolver_pesos_render({ checkpoint: projeto.checkpoint, estilo }, deps_modelos)
    res.status(202).json({ jobs: enfileirar_cena(projeto, ordem, pesos, 'interativo', resolver_workspace()) })
  })

  // "Renderizar tudo" (telas-projeto): todas as cenas, em ordem, batch.
  app.post('/api/render/:id', (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    const opcoes = ler_opcoes_render(req.body)
    if ('erro' in opcoes) {
      res.status(400).json({ erro: opcoes.erro })
      return
    }
    for (let ordem = 1; ordem <= projeto.num_cenas; ordem++) exigir_ingles(banco, projeto.id, ordem)
    const estilo = opcoes.estilo === undefined ? (projeto.estilo ?? null) : opcoes.estilo
    const pesos = resolver_pesos_render({ checkpoint: projeto.checkpoint, estilo }, deps_modelos)
    const workspace = resolver_workspace()
    const jobs: Array<{ id: string; referencia: string }> = []
    for (let ordem = 1; ordem <= projeto.num_cenas; ordem++) {
      jobs.push(...enfileirar_cena(projeto, ordem, pesos, 'batch', workspace))
    }
    res.status(202).json({ jobs })
  })

  // video-ken-burns · D-5 · Vídeo de UMA cena: refaz mesmo com vídeo existente; exige imagem.
  app.post('/api/render/:id/cena/:ordem/video', async (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    const ordem = Number(req.params.ordem)
    if (!Number.isInteger(ordem) || ordem < 1 || ordem > projeto.num_cenas) {
      res.status(400).json({ erro: `Cena inválida: use um número entre 1 e ${projeto.num_cenas}.` })
      return
    }
    // tarefa 1.9 · só o modo `movimento` usa o ComfyUI (Ken Burns não é bloqueado).
    if (projeto.modo_video === 'movimento') exigir_ingles(banco, projeto.id, ordem, true)
    // movimento-real-comfyui · D11 · modo `movimento` sem pesos: 422 antes do 202.
    if (projeto.modo_video === 'movimento') await garantir_pesos_movimento(projeto.modelo_movimento, deps_modelos)
    const workspace = resolver_workspace()
    if (!existsSync(path.join(pasta_cena(workspace, projeto.alias, ordem), 'imagem.png'))) {
      throw new ErroOperacional(
        'A cena ainda não tem imagem: gere a imagem antes de gerar o vídeo.',
        'Gere a imagem da cena na etapa Cenas e tente de novo.',
      )
    }
    res.status(202).json({ jobs: [enfileirar_video_cena(banco, executor, projeto, ordem, 'interativo', workspace)] })
  })

  // video-ken-burns · D-5 · Vídeos pendentes: cenas com imagem e sem vídeo (lista vazia é 202).
  app.post('/api/render/:id/videos-pendentes', async (req, res) => {
    const projeto = obter_projeto(banco, req.params.id)
    if (!projeto) {
      res.status(404).json({ erro: 'Projeto não encontrado.' })
      return
    }
    // tarefa 1.9 · só o modo `movimento` usa o ComfyUI (Ken Burns não é bloqueado).
    if (projeto.modo_video === 'movimento') {
      for (let ordem = 1; ordem <= projeto.num_cenas; ordem++) exigir_ingles(banco, projeto.id, ordem, true)
    }
    // movimento-real-comfyui · D11 · modo `movimento` sem pesos: 422 antes do 202.
    if (projeto.modo_video === 'movimento') await garantir_pesos_movimento(projeto.modelo_movimento, deps_modelos)
    const workspace = resolver_workspace()
    const jobs: Array<{ id: string; referencia: string }> = []
    for (let ordem = 1; ordem <= projeto.num_cenas; ordem++) {
      const pasta = pasta_cena(workspace, projeto.alias, ordem)
      if (existsSync(path.join(pasta, 'imagem.png')) && !existsSync(path.join(pasta, 'video.mp4'))) {
        jobs.push(enfileirar_video_cena(banco, executor, projeto, ordem, 'batch', workspace))
      }
    }
    res.status(202).json({ jobs })
  })
}
