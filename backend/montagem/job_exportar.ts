// narracao-primeiro · 6.4 · D5 · Job exportar (spec: export-video): renderiza a linha do tempo do episódio com o
// Remotion, normaliza o volume (-14 LUFS) e grava `video_final[_ep<n>].mp4` em projetos/<alias>/, com `.srt`, `.vtt`,
// `.m4a` e `.json` (metadados, com `lufs`) ao lado. A linha vai nos parâmetros do job (a rota a leu e validou);
// o job revalida os arquivos citados ao iniciar. Sem concat e sem faixa de legenda no MP4 (a legenda é queimada).
// ffmpeg via `ExecutarFfmpeg` (binário detectado pelo painel Ferramentas); o render roda sem GPU (D5).
import { existsSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { esquema_linha_do_tempo, type LinhaDoTempo } from '../../compartilhado/contratos/linha_do_tempo'
import { probes_reais } from '../ferramentas/ferramentas'
import { pasta_projeto } from '../nucleo/caminhos'
import { ErroOperacional } from '../nucleo/erros'
import { caminho_ffprobe, criar_executar_ffmpeg, sondar_duracao, type ExecutarFfmpeg, type FuncaoSondar } from '../nucleo/executar_ffmpeg'
import { caminho_tmp } from '../nucleo/gravacao_atomica'
import { converter_erro_permissao } from '../nucleo/permissoes'
import { legendas_da_trilha, para_srt, para_vtt } from './legenda'
import { arquivo_final, marca_linha, mensagem_problemas, validar_arquivos_linha } from './montagem'
import { normalizar_volume } from './normalizar_volume'
import { renderizar_episodio, type OpcoesRenderizar } from './renderizador_remotion'

// Mesmo tipo do executor de ffmpeg do backend (testes injetam um fake que também imprime o loudnorm no stderr).
export type FuncaoFfmpeg = ExecutarFfmpeg
export type FuncaoRenderizar = (opcoes: OpcoesRenderizar) => Promise<{ quadros: number }>

export interface DadosExportar {
  alias: string
  workspace: string
  // Linha do tempo do episódio, como estava ao pedir a exportação.
  linha_do_tempo: LinhaDoTempo
  episodio?: number
  // Com mais de um episódio no projeto, a saída leva o sufixo `_ep<n>`.
  multi_episodio?: boolean
}

// Nome-base da saída; só `episodio` + `multi` dão `video_final_ep<n>`.
// Fonte única do nome: `arquivo_final` (montagem.ts), sem a extensão.
export function nome_final(episodio?: number, multi?: boolean): string {
  return arquivo_final(episodio ?? 1, episodio !== undefined && multi === true).replace(/\.mp4$/, '')
}

const AJUDA_FFMPEG = {
  erro: 'ffmpeg não foi encontrado nesta máquina.',
  sugestao: 'Instale (ex.: winget install Gyan.FFmpeg) ou coloque o binário em ferramentas/ffmpeg/ e verifique no painel Ferramentas.',
}

// ffmpeg real: o binário detectado pelo painel Ferramentas é resolvido a cada uso.
export const ffmpeg_padrao: FuncaoFfmpeg = async (args, opcoes) => {
  const binario = probes_reais().ffmpeg_binario()
  if (!binario) throw new ErroOperacional(AJUDA_FFMPEG.erro, AJUDA_FFMPEG.sugestao)
  await criar_executar_ffmpeg(binario)(args, opcoes)
}

function ler_dados(parametros: unknown): DadosExportar {
  const dados = parametros as Partial<DadosExportar> | null
  if (!dados || typeof dados.alias !== 'string' || typeof dados.workspace !== 'string' || !dados.linha_do_tempo) {
    throw new ErroOperacional('O job de exportação não trouxe a linha do tempo do episódio.', 'Monte a linha do tempo no Estúdio e acione "Exportar" de novo.')
  }
  const linha = esquema_linha_do_tempo.safeParse(dados.linha_do_tempo)
  if (!linha.success) {
    throw new ErroOperacional('A linha do tempo do job de exportação é inválida.', 'Monte a linha do tempo de novo e acione "Exportar" de novo.')
  }
  return { ...(dados as DadosExportar), linha_do_tempo: linha.data }
}

// Sonda padrão: o ffprobe fica ao lado do ffmpeg detectado; sem ele, a duração vira `null`.
export const sondar_padrao: FuncaoSondar = async (arquivo, signal) => {
  const ffmpeg = probes_reais().ffmpeg_binario()
  if (!ffmpeg) return null
  return sondar_duracao(caminho_ffprobe(ffmpeg))(arquivo, signal)
}

export interface DepsExportar {
  ffmpeg?: FuncaoFfmpeg
  renderizar?: FuncaoRenderizar
  sondar?: FuncaoSondar
}

// Etapas: Renderizando 0–80 (pelos quadros), Ajustando o volume 80–90, Gravando legendas 90–100. O 100 só vem
// depois de tudo no lugar; render e normalização gravam em `.tmp` e o Node renomeia, então falha ou
// cancelamento preserva o final anterior. O `signal` vai ao render, ao ffmpeg e à sonda.
export function criar_manipulador_exportar(deps: DepsExportar = {}): ManipuladorJob {
  const executar = deps.ffmpeg ?? ffmpeg_padrao
  const renderizar: FuncaoRenderizar = deps.renderizar ?? ((o) => renderizar_episodio(o))
  const sondar = deps.sondar ?? sondar_padrao
  return async (apoio) => {
    try {
      await exportar(apoio)
    } catch (erro) {
      // "Permission denied" do ffmpeg vira o erro de permissão padronizado.
      throw converter_erro_permissao(erro)
    }
  }

  async function exportar({ parametros, signal, reportar }: Parameters<ManipuladorJob>[0]): Promise<void> {
    const dados = ler_dados(parametros)
    const pasta = pasta_projeto(dados.workspace, dados.alias)
    const linha = dados.linha_do_tempo

    // A pré-condição vale também na hora de rodar (um arquivo pode ter sumido desde que enfileirou).
    const problemas = validar_arquivos_linha(pasta, linha)
    if (problemas.length > 0) {
      const { erro, sugestao } = mensagem_problemas(problemas)
      throw new ErroOperacional(erro, sugestao, 422, { problemas })
    }
    // Sem ffmpeg não adianta renderizar minutos para falhar na normalização.
    if (!deps.ffmpeg && !probes_reais().ffmpeg_binario()) throw new ErroOperacional(AJUDA_FFMPEG.erro, AJUDA_FFMPEG.sugestao)

    const base = path.join(pasta, nome_final(dados.episodio, dados.multi_episodio))
    // Tudo é gerado em `.tmp` e só renomeado no fim: erro ou cancelamento no meio não deixa um MP4 novo com anexos velhos.
    const render_tmp = `${base}.render.tmp.mp4`
    const mp4_tmp = caminho_tmp(`${base}.mp4`)
    const srt_tmp = caminho_tmp(`${base}.srt`)
    const vtt_tmp = caminho_tmp(`${base}.vtt`)
    const json_tmp = caminho_tmp(`${base}.json`)
    const m4a_tmp = caminho_tmp(`${base}.m4a`)
    try {
      reportar(0, 'Renderizando')
      await renderizar({
        linha_do_tempo: linha,
        pasta_projeto: pasta,
        saida: render_tmp,
        aoProgresso: (feitos, total) => reportar(total > 0 ? Math.min(80, (80 * feitos) / total) : 0, 'Renderizando'),
        signal,
      })
      if (signal.aborted) throw new Error('exportação cancelada')

      reportar(80, 'Ajustando o volume')
      rmSync(mp4_tmp, { force: true })
      const { lufs } = await normalizar_volume(executar, render_tmp, mp4_tmp, { signal })
      if (signal.aborted) throw new Error('exportação cancelada')
      if (!existsSync(mp4_tmp)) {
        throw new ErroOperacional(`A ferramenta terminou, mas ${path.basename(base)}.mp4 não foi criado.`, 'Confira a saída da ferramenta e tente novamente.')
      }
      rmSync(render_tmp, { force: true })

      reportar(90, 'Gravando legendas')
      const trilha = linha.trilhas.find((t) => t.tipo === 'legenda')
      const legendas = trilha?.tipo === 'legenda' ? legendas_da_trilha(trilha.itens) : []
      if (legendas.length > 0) {
        writeFileSync(srt_tmp, para_srt(legendas), 'utf8')
        writeFileSync(vtt_tmp, para_vtt(legendas), 'utf8')
      }

      // Metadados ao lado do final; sem ffprobe (ou com erro na sonda), a duração é `null`. `linha_marca` identifica a
      // linha do tempo usada: se a do episódio mudar depois, o final aparece desatualizado (montagem.ts).
      let duracao_s: number | null = null
      try {
        duracao_s = await sondar(mp4_tmp, signal)
      } catch {
        duracao_s = null
      }
      writeFileSync(json_tmp, JSON.stringify({ duracao_s, tamanho_bytes: statSync(mp4_tmp).size, criado_em: new Date().toISOString(), lufs, linha_marca: marca_linha(linha) }), 'utf8')

      // Áudio do episódio (já normalizado) ao lado do mp4.
      rmSync(m4a_tmp, { force: true })
      await executar(['-y', '-i', mp4_tmp, '-vn', '-c:a', 'copy', m4a_tmp], { signal, cwd: pasta })
      if (signal.aborted) throw new Error('exportação cancelada')
      if (!existsSync(m4a_tmp)) {
        throw new ErroOperacional(`A ferramenta terminou, mas ${path.basename(base)}.m4a não foi criado.`, 'Confira a saída da ferramenta e tente novamente.')
      }

      // Tudo pronto: troca os arquivos de uma vez (o MP4 por último).
      if (legendas.length > 0) {
        renameSync(srt_tmp, `${base}.srt`)
        renameSync(vtt_tmp, `${base}.vtt`)
      } else {
        rmSync(`${base}.srt`, { force: true })
        rmSync(`${base}.vtt`, { force: true })
      }
      renameSync(json_tmp, `${base}.json`)
      renameSync(m4a_tmp, `${base}.m4a`)
      renameSync(mp4_tmp, `${base}.mp4`)
      reportar(100)
    } finally {
      for (const f of [render_tmp, mp4_tmp, srt_tmp, vtt_tmp, json_tmp, m4a_tmp]) if (existsSync(f)) rmSync(f, { force: true })
    }
  }
}
