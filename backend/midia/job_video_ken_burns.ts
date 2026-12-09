// video-ken-burns · design D-4 · Job de vídeo Ken Burns: transforma a imagem da cena num clipe
// (zoom/pan) com o ffmpeg do app. Grava `video.tmp.mp4` na pasta da cena e só renomeia para
// `video.mp4` no sucesso; no erro ou cancelamento apaga o `.tmp`. Não usa o ComfyUI.
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { pasta_cena } from '../nucleo/caminhos'
import { ErroOperacional } from '../nucleo/erros'
import { duracao_clipe } from './duracao_clipe'
import { faixa_duracao } from '../modelos/visuais'
import { criar_executar_ffmpeg, ler_progresso_ffmpeg, type ExecutarFfmpeg } from '../nucleo/executar_ffmpeg'
import { montar_args_ken_burns, total_frames } from './ken_burns'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { gravar_atomico } from '../nucleo/gravacao_atomica'
import { converter_erro_permissao } from '../nucleo/permissoes'
import { gravar_assinatura_video } from './assinatura_cena'

export type ResolucaoVideo = '720p' | '1080p'

export interface DadosVideoKenBurns {
  alias: string
  ordem: number
  workspace: string
  seed: string                          // seed da cena (string hex): escolhe o movimento
  duracao_cena_s: number                // duração do projeto, usada quando a cena não tem áudio
  resolucao: ResolucaoVideo
}

export interface ApoioVideo {
  reportar(progresso: number, etapa?: string | null): void
  signal: AbortSignal
}

export interface DepsVideoKenBurns {
  // Caminho do ffmpeg do app (`probes_reais().ffmpeg_binario`); `null` = não instalado.
  ffmpeg_binario: () => string | null
  // Injetável nos testes; padrão: `criar_executar_ffmpeg(binario)`.
  executar_ffmpeg?: ExecutarFfmpeg
  // Só para testes: ignora a regra de duração (D-2, piso de 3 s), p.ex. o clipe real de 1 s.
  duracao_forcada_s?: number
  // episodio-editavel 1.4: com o banco (e o projeto do job), grava `assinatura_video` ao concluir.
  banco?: DatabaseSync
}

const FPS = 24
export const TAMANHOS: Record<ResolucaoVideo, { largura: number; altura: number }> = {
  '720p': { largura: 1280, altura: 720 },
  '1080p': { largura: 1920, altura: 1080 },
}

export async function executar_video_ken_burns(
  dados: DadosVideoKenBurns,
  apoio: ApoioVideo,
  deps: DepsVideoKenBurns,
): Promise<number> {                       // devolve a duração (s) usada no clipe
  const binario = deps.ffmpeg_binario()
  if (!binario) {
    throw new ErroOperacional(
      'O ffmpeg não está instalado. Instale-o pelo painel Ferramentas.',
      'Abra o painel Ferramentas, instale o ffmpeg e tente de novo.',
    )
  }
  const pasta = pasta_cena(dados.workspace, dados.alias, dados.ordem)
  const imagem = path.join(pasta, 'imagem.png')
  if (!existsSync(imagem)) {
    throw new ErroOperacional(
      'A cena ainda não tem imagem: gere a imagem antes de gerar o vídeo.',
      'Gere a imagem da cena na etapa Cenas e tente de novo.',
    )
  }
  const wav = path.join(pasta, 'audio.wav')
  const duracao_s = deps.duracao_forcada_s ?? duracao_clipe(existsSync(wav) ? wav : null, dados.duracao_cena_s, faixa_duracao('ken_burns').max)
  const { largura, altura } = TAMANHOS[dados.resolucao]
  const frames = total_frames(duracao_s, FPS)

  const final = path.join(pasta, 'video.mp4')
  const executar = deps.executar_ffmpeg ?? criar_executar_ffmpeg(binario)

  mkdirSync(pasta, { recursive: true })
  apoio.reportar(0, 'Gerando vídeo')
  // D1: o ffmpeg grava video.tmp.mp4 na pasta da cena e o Node renomeia para video.mp4;
  // erro ou cancelamento apagam o .tmp e preservam o video.mp4 anterior.
  try {
    await gravar_atomico(final, async (caminho_tmp) => {
      const args = montar_args_ken_burns({
        imagem, saida: caminho_tmp, duracao_s, fps: FPS, largura, altura, seed: dados.seed,
      })
      await executar(args, {
        signal: apoio.signal,
        ao_progresso_linha: (linha) => {
          const p = ler_progresso_ffmpeg(linha, frames)
          if (p !== null) apoio.reportar(p, 'Gerando vídeo')
        },
      })
    }, apoio.signal)
  } catch (erro) {
    throw converter_erro_permissao(erro)
  }
  apoio.reportar(100, 'Vídeo gerado')
  return duracao_s
}

// video-ken-burns · D-4 · Escolha do executor por modo de vídeo do projeto.
export type ModoVideo = 'ken_burns' | 'movimento'

// Parâmetros do job `render_video` (e base do `render_movimento`): dados do Ken Burns + o modo.
export type ParametrosRenderVideo = DadosVideoKenBurns & { modo?: ModoVideo }

function ler_dados_video(parametros: unknown): ParametrosRenderVideo {
  const d = parametros as Partial<ParametrosRenderVideo> | null
  if (
    !d ||
    typeof d.alias !== 'string' ||
    typeof d.workspace !== 'string' ||
    typeof d.ordem !== 'number' ||
    typeof d.seed !== 'string' ||
    typeof d.duracao_cena_s !== 'number' ||
    (d.resolucao !== '720p' && d.resolucao !== '1080p')
  ) {
    throw new ErroOperacional(
      'O job de vídeo não trouxe os dados da cena.',
      'Gere o vídeo de novo pela etapa Render.',
    )
  }
  return d as ParametrosRenderVideo
}

// Manipulador `render_video` (parâmetros: `ParametrosRenderVideo`).
export function criar_manipulador_render_video(deps: DepsVideoKenBurns): ManipuladorJob {
  return async ({ job, parametros, signal, reportar }) => {
    const dados = ler_dados_video(parametros)
    const duracao_s = await executar_video_ken_burns(dados, { reportar, signal }, deps)
    if (deps.banco && job.projeto_id) {
      gravar_assinatura_video(deps.banco, job.projeto_id, dados.ordem, { duracao_s, modo_video: 'ken_burns', modelo_movimento: '' })
    }
  }
}
