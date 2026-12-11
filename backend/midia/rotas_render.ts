// imagem-real-por-cena · D11 · Rotas de render: validam de forma síncrona (404/400/422) e
// enfileiram o job `render_imagem` por cena. video-ken-burns · D-5: ao concluir a imagem, o
// manipulador encadeia o `render_video` (modo `ken_burns`); as rotas de vídeo abaixo geram só os
// vídeos (por cena ou pendentes). Respondem 202 `{ jobs: [{ id, referencia }] }`. O prompt, o seed e
// o negativo vêm de `prompt_da_cena`; o kit `imagem` (FLUX.2 klein) é conferido por
// `garantir_kit_imagem` antes do 202. A cena avulsa é interativa; os vídeos pendentes são batch.
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Express } from 'express'
import type { ExecutorJobs } from '../fila/executor_jobs'
import { obter_projeto } from '../projetos/projetos'
import { garantir_kit_imagem, type DepsModelos } from '../modelos/catalogo_modelos'
import { ErroOperacional } from '../nucleo/erros'
import { enfileirar_imagem_cena } from './enfileirar_midia'
import { enfileirar_video_cena } from './enfileirar_video'
import { garantir_kit } from '../modelos/kits'
import { exigir_ingles } from '../traducao/traduzir_prompts'
import { pasta_cena } from '../nucleo/caminhos'

export interface ContextoRotasRender {
  banco: DatabaseSync
  executor: ExecutorJobs
  resolver_workspace: () => string
  deps_modelos?: DepsModelos
}

export function registrar_rotas_render(app: Express, ctx: ContextoRotasRender): void {
  const { banco, executor, resolver_workspace, deps_modelos } = ctx

  // Render de UMA cena (spec render-comfyui): enfileira a imagem (D11), interativa; o vídeo é
  // encadeado quando ela conclui. O prompt é montado a partir da cena e dos personagens.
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
    exigir_ingles(banco, projeto.id, ordem)
    // Lança ErroOperacional (422) antes do 202 se o kit `imagem` não estiver instalado.
    garantir_kit_imagem(deps_modelos)
    const job = enfileirar_imagem_cena(banco, executor, projeto, ordem, 'interativo', resolver_workspace())
    res.status(202).json({ jobs: [job] })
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
    if (projeto.modo_video === 'movimento') await garantir_kit('video_ia', deps_modelos)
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
    if (projeto.modo_video === 'movimento') await garantir_kit('video_ia', deps_modelos)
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
