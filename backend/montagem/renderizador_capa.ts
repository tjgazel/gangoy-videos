// pacote-publicacao · 4.2 · D7 · Render da capa (imagem parada) com o `renderStill` do Remotion.
// Mesmo bundle e mesmo navegador do render do vídeo (`renderizador_remotion.ts`): composição `Capa` em JPEG 90.
// Em erro apaga o arquivo `saida`.
import { rmSync } from 'node:fs'
import { renderStill, selectComposition } from '@remotion/renderer'
import type { MarcaCanal } from '../../compartilhado/contratos/canal'
import { ErroOperacional } from '../nucleo/erros'
import { deps_reais } from './renderizador_remotion'
import { iniciar_servidor_midia } from './servidor_midia_efemero'

export interface OpcoesCapa {
  texto: string
  marca: MarcaCanal
  /** Pasta servida ao render: `fundo` e `logo` são caminhos relativos a ela. */
  pasta_midia: string
  fundo: string | null
  logo: string | null
  /** JPEG de saída (o chamador o renomeia); apagado se o render falhar. */
  saida: string
}

/** Pontos de injeção (testes trocam `render_still`/`selecionar`; o resto reaproveita o render do vídeo). */
export interface DepsCapa {
  navegador: () => string | null
  serve_url: () => Promise<string>
  binarios: () => string | undefined
  render_still: typeof renderStill
  selecionar: typeof selectComposition
}

export const deps_capa_reais: DepsCapa = {
  navegador: deps_reais.navegador,
  serve_url: deps_reais.serve_url,
  binarios: deps_reais.binarios,
  render_still: renderStill,
  selecionar: selectComposition,
}

export async function renderizar_capa(opcoes: OpcoesCapa, deps: DepsCapa = deps_capa_reais): Promise<void> {
  const { texto, marca, pasta_midia, fundo, logo, saida } = opcoes
  const navegador = deps.navegador()
  if (!navegador) {
    throw new ErroOperacional(
      'O navegador do render não está instalado.',
      'Abra o painel Ferramentas e instale o "Navegador do render (Chrome Headless Shell)"; depois tente gerar a capa de novo.',
      422,
    )
  }
  const servidor = await iniciar_servidor_midia(pasta_midia)
  try {
    const serveUrl = await deps.serve_url()
    const inputProps = { texto, marca, fundo_url: fundo ? servidor.url_de(fundo) : null, logo_url: logo ? servidor.url_de(logo) : null }
    const comum = { serveUrl, inputProps, browserExecutable: navegador, binariesDirectory: deps.binarios() ?? null, logLevel: 'error' as const }
    const composition = await deps.selecionar({ ...comum, id: 'Capa' })
    await deps.render_still({
      ...comum,
      composition,
      output: saida,
      imageFormat: 'jpeg',
      jpegQuality: 90,
      overwrite: true,
      chromiumOptions: { gl: null },
    })
  } catch (erro) {
    rmSync(saida, { force: true })
    throw erro
  } finally {
    await servidor.fechar()
  }
}
