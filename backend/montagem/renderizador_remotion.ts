// narracao-primeiro · 6.3 · D5 · Render da linha do tempo com o Remotion, no processo da API.
// Fluxo: navegador (painel Ferramentas) → bundle → servidor de mídia efêmero → selectComposition →
// renderMedia (h264, progresso por quadro, cancelável). Em erro ou cancelamento apaga o arquivo `saida`.
import { existsSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { makeCancelSignal, renderMedia, selectComposition } from '@remotion/renderer'
import type { LinhaDoTempo } from '../../compartilhado/contratos/linha_do_tempo'
import { config_padrao } from '../nucleo/config'
import { probes_reais } from '../ferramentas/ferramentas'
import { ErroOperacional } from '../nucleo/erros'
import { iniciar_servidor_midia } from './servidor_midia_efemero'

export interface OpcoesRenderizar {
  linha_do_tempo: LinhaDoTempo
  /** Pasta do projeto: raiz dos `arquivo` da linha do tempo. */
  pasta_projeto: string
  /** MP4 temporário de saída (o chamador o renomeia); apagado se o render falhar ou for cancelado. */
  saida: string
  aoProgresso?: (quadros_feitos: number, quadros_total: number) => void
  signal?: AbortSignal
}

/** Pontos de injeção (testes trocam `render_media`/`selecionar`; o resto tem padrão real). */
export interface DepsRenderizador {
  navegador: () => string | null
  serve_url: () => Promise<string>
  binarios: () => string | undefined
  nucleos: () => number
  render_media: typeof renderMedia
  selecionar: typeof selectComposition
}

export interface DepsServeUrl {
  dir_video_bundle: string
  raiz_app: string
  // Produção (Electron empacotado): o bundle vem pronto em GANGOY_DIR_VIDEO_BUNDLE.
  empacotado: boolean
  fazer_bundle: (raiz_app: string) => Promise<string>
}

// Produção: usa o bundle de `dir_video_bundle` (gerado no build); sem ele, `bundle()` uma vez.
// Dev: `out/video-bundle` pode ser de um build antigo e o render usaria o código velho em silêncio, então o bundle
// é feito na hora (uma vez por processo; o resultado fica em cache). Promessa que falhou é descartada para a próxima
// exportação tentar de novo.
export function criar_resolvedor_serve_url(deps: () => DepsServeUrl): () => Promise<string> {
  let bundle_feito: Promise<string> | null = null
  return async () => {
    const { dir_video_bundle, raiz_app, empacotado, fazer_bundle } = deps()
    if (empacotado && existsSync(path.join(dir_video_bundle, 'index.html'))) return dir_video_bundle
    if (!bundle_feito) {
      const promessa = fazer_bundle(raiz_app)
      bundle_feito = promessa
      promessa.catch(() => {
        if (bundle_feito === promessa) bundle_feito = null
      })
    }
    return bundle_feito
  }
}

const serve_url_padrao = criar_resolvedor_serve_url(() => {
  const { dir_video_bundle, raiz_app } = config_padrao()
  return {
    dir_video_bundle,
    raiz_app,
    empacotado: (process.env.GANGOY_DIR_VIDEO_BUNDLE ?? '').trim() !== '',
    fazer_bundle: (raiz) => import('@remotion/bundler').then(({ bundle }) => bundle({ entryPoint: path.join(raiz, 'compartilhado', 'video', 'raiz.tsx'), rootDir: raiz })),
  }
})

// Empacotado: o compositor fica fora do asar (`asarUnpack`). Em dev o Remotion o resolve sozinho.
function binarios_padrao(): string | undefined {
  const recursos = (process as { resourcesPath?: string }).resourcesPath
  const dir = recursos && path.join(recursos, 'app.asar.unpacked', 'node_modules', '@remotion', 'compositor-win32-x64-msvc')
  return dir && existsSync(dir) ? dir : undefined
}

export const deps_reais: DepsRenderizador = {
  navegador: () => probes_reais().navegador_render_binario?.() ?? null,
  serve_url: serve_url_padrao,
  binarios: binarios_padrao,
  nucleos: () => os.availableParallelism(),
  render_media: renderMedia,
  selecionar: selectComposition,
}

function arquivos_da_linha(linha: LinhaDoTempo): string[] {
  const arquivos = new Set<string>()
  for (const trilha of linha.trilhas) {
    if (trilha.tipo === 'narracao') trilha.itens.forEach((i) => arquivos.add(i.arquivo))
    if (trilha.tipo === 'cenas') {
      for (const i of trilha.itens) if (i.visual.tipo !== 'espera') arquivos.add(i.visual.arquivo)
    }
  }
  return [...arquivos]
}

export async function renderizar_episodio(
  opcoes: OpcoesRenderizar,
  deps: DepsRenderizador = deps_reais,
): Promise<{ quadros: number }> {
  const { linha_do_tempo, pasta_projeto, saida, aoProgresso, signal } = opcoes
  const navegador = deps.navegador()
  if (!navegador) {
    throw new ErroOperacional(
      'O navegador do render não está instalado.',
      'Abra o painel Ferramentas e instale o "Navegador do render (Chrome Headless Shell)"; depois tente exportar de novo.',
      422,
    )
  }
  const servidor = await iniciar_servidor_midia(pasta_projeto)
  const { cancelSignal, cancel } = makeCancelSignal()
  const ao_abortar = () => cancel()
  signal?.addEventListener('abort', ao_abortar, { once: true })
  try {
    const serveUrl = await deps.serve_url()
    const urls = Object.fromEntries(arquivos_da_linha(linha_do_tempo).map((a) => [a, servidor.url_de(a)]))
    const inputProps = { linha_do_tempo, urls }
    const comum = { serveUrl, inputProps, browserExecutable: navegador, binariesDirectory: deps.binarios() ?? null, logLevel: 'error' as const }
    const composition = await deps.selecionar({ ...comum, id: 'Episodio', cancelSignal })
    if (signal?.aborted) cancel()
    await deps.render_media({
      ...comum,
      composition,
      codec: 'h264',
      outputLocation: saida,
      overwrite: true,
      // Software (sem GPU): o spike mediu `gl: null` como o mais rápido (D5, "Spike medido").
      chromiumOptions: { gl: null },
      concurrency: Math.max(1, Math.floor(deps.nucleos() / 2)),
      cancelSignal,
      onProgress: (p) => aoProgresso?.(p.renderedFrames, composition.durationInFrames),
    })
    return { quadros: composition.durationInFrames }
  } catch (erro) {
    rmSync(saida, { force: true })
    throw erro
  } finally {
    signal?.removeEventListener('abort', ao_abortar)
    await servidor.fechar()
  }
}
