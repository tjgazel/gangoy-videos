// F2 · T-3 · Job exportar (spec: export-video): junta os video.mp4 das cenas,
// na ordem, com o concat demuxer do ffmpeg e grava video_final.mp4 em
// projetos/<alias>/. Pré-condição (voz-e-montagem-na-tela · D6): todas as cenas têm
// video.mp4 e, quando há fala, audio.wav — a rota recusa com 422 antes de enfileirar e o
// job revalida ao iniciar (D-5: ffmpeg via execFile do Node, binário
// detectado pelo painel Ferramentas F0).
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { ManipuladorJob } from '../fila/ciclo_job'
import { probes_reais } from '../ferramentas/ferramentas'
import { pasta_cena, pasta_projeto } from '../nucleo/caminhos'
import { ErroOperacional } from '../nucleo/erros'
import { caminho_ffprobe, criar_executar_ffmpeg, sondar_duracao, type FuncaoSondar } from '../nucleo/executar_ffmpeg'
import { caminho_tmp, gravar_atomico } from '../nucleo/gravacao_atomica'
import { texto_falado } from '../midia/assinatura_cena'
import { duracao_wav_s } from '../midia/duracao_clipe'
import { montar_legendas, para_srt, para_vtt, type CenaLegenda, type Legenda } from './legenda'
import { converter_erro_permissao } from '../nucleo/permissoes'
import { arquivo_final, audio_exigido, cenas_do_job, mensagem_problemas, validar_montagem, type CenaMontagem } from './montagem'

// Função injetável: (binário, args, diretório de trabalho) — testes trocam por
// un fake (padrão da F1: job_enredo injeta o chat do Ollama). executor-jobs · D-9: o `signal`
// (opcional) cancela o processo do ffmpeg.
export type FuncaoFfmpeg = (binario: string, args: string[], diretorio: string, signal?: AbortSignal) => Promise<void>

export interface DadosExportar {
  alias: string
  num_cenas: number
  workspace: string
  // D6: cenas com o texto falado, para saber quais exigem audio.wav (a rota preenche).
  cenas?: CenaMontagem[]
  // episodios-e-documento · D8: ordens globais das cenas do episódio (ausente: 1..num_cenas).
  episodio?: number
  ordens?: number[]
  // Com mais de um episódio no projeto, a saída leva o sufixo `_ep<n>`.
  multi_episodio?: boolean
}

// D8: nome-base da saída/lista; só `episodio` + `multi` dão `video_final_ep<n>`.
// Fonte única do nome: `arquivo_final` (montagem.ts), sem a extensão.
export function nome_final(episodio?: number, multi?: boolean): string {
  return arquivo_final(episodio ?? 1, episodio !== undefined && multi === true).replace(/\.mp4$/, '')
}

// ffmpeg real (D-5): execFile sem shell, via executar_ffmpeg. O binário detectável vem do painel
// Ferramentas (F0 C-5); quem injeta un fake (testes) ignora este argumento.
// 'ffmpeg' é o marcador do binário padrão: a implementação real o substitui
// pelo caminho detectado.
const BINARIO_PADRAO = 'ffmpeg'

export const ffmpeg_padrao: FuncaoFfmpeg = (binario, args, diretorio, signal) =>
  new Promise((resolve, reject) => {
    const alvo = binario === BINARIO_PADRAO ? probes_reais().ffmpeg_binario() : binario
    if (!alvo) {
      reject(
        new ErroOperacional(
          'ffmpeg não foi encontrado nesta máquina.',
          'Instale (ex.: winget install Gyan.FFmpeg) ou coloque o binário em ferramentas/ffmpeg/ e verifique no painel Ferramentas.',
        ),
      )
      return
    }
    // video-ken-burns · D-3: a execução (código de saída, abort com kill da árvore) fica em executar_ffmpeg.
    criar_executar_ffmpeg(alvo)(args, { cwd: diretorio, signal }).then(resolve, reject)
  })

function ler_dados(parametros: unknown): DadosExportar {
  const dados = parametros as Partial<DadosExportar> | null
  if (
    !dados ||
    typeof dados.alias !== 'string' ||
    typeof dados.workspace !== 'string' ||
    typeof dados.num_cenas !== 'number'
  ) {
    throw new ErroOperacional(
      'O job de exportação não trouxe os dados do projeto.',
      'Acione "Exportar MP4" de novo pela etapa Montagem.',
    )
  }
  return dados as DadosExportar
}

// D9: sonda padrão, o ffprobe fica ao lado do ffmpeg detectado; sem ele, a duração vira `null`.
export const sondar_padrao: FuncaoSondar = async (arquivo, signal) => {
  const ffmpeg = probes_reais().ffmpeg_binario()
  if (!ffmpeg) return null
  return sondar_duracao(caminho_ffprobe(ffmpeg))(arquivo, signal)
}

export interface DepsExportar {
  ffmpeg?: FuncaoFfmpeg
  // D9: sonda de duração injetável (testes trocam por um fake).
  sondar?: FuncaoSondar
}

// executor-jobs · D-5/D-9 · Manipulador `exportar` (parâmetros: `DadosExportar`).
// Progresso por passo `i/(N+1)`, com as etapas "Cena i de N" e "Juntando clipes" (D10); o 100 só
// vem depois de o final estar no lugar (D1: o ffmpeg grava video_final.tmp.mp4 na pasta do projeto
// e o Node renomeia só após terminar sem erro, então falha/abort preserva o final anterior). O `signal` vai ao ffmpeg e à sonda.
export function criar_manipulador_exportar(deps: DepsExportar = {}): ManipuladorJob {
  const ffmpeg = deps.ffmpeg ?? ffmpeg_padrao
  const sondar = deps.sondar ?? sondar_padrao
  return async (apoio) => {
    try {
      await exportar(apoio)
    } catch (erro) {
      // D4: "Permission denied" do ffmpeg vira o erro de permissão padronizado.
      throw converter_erro_permissao(erro)
    }
  }

  async function exportar({ parametros, signal, reportar }: Parameters<ManipuladorJob>[0]): Promise<void> {
    const dados = ler_dados(parametros)
    const pasta = pasta_projeto(dados.workspace, dados.alias)

    // D6: a pré-condição vale também na hora de rodar (um arquivo pode ter sumido desde que enfileirou).
    const ordens = dados.ordens ?? Array.from({ length: dados.num_cenas }, (_, i) => i + 1)
    const cenas_base = cenas_do_job(dados.cenas, dados.num_cenas)
    const cenas_validar = dados.ordens
      ? dados.ordens.map((o) => cenas_base.find((c) => c.ordem === o) ?? { ordem: o, texto_fala: '', descricao: '' })
      : cenas_base
    const problemas = validar_montagem(dados.workspace, dados.alias, cenas_validar)
    if (problemas.length > 0) {
      const { erro, sugestao } = mensagem_problemas(problemas)
      throw new ErroOperacional(erro, sugestao, 422, { problemas })
    }

    const nome = nome_final(dados.episodio, dados.multi_episodio)
    const sufixo_lista = nome.slice('video_final'.length)
    const n_cenas = ordens.length
    const total = n_cenas + 1
    // Mux por cena (Tarefa 1.2)
    for (let i = 1; i <= n_cenas; i++) {
      reportar((100 * (i - 1)) / total, `Cena ${i} de ${n_cenas}`)
      const cenaDir = pasta_cena(dados.workspace, dados.alias, ordens[i - 1])
      const audioFile = path.join(cenaDir, 'audio.wav')
      const outputClip = path.join(cenaDir, 'completo.mp4')
      // D1: o ffmpeg grava completo.tmp.mp4 na pasta da cena e o Node renomeia o clipe.
      await gravar_atomico(outputClip, async (caminho_tmp) => {
      if (existsSync(audioFile)) {
        // Com áudio: muxar vídeo + áudio com aac e padding
        await ffmpeg(
          BINARIO_PADRAO,
          ['-y', '-i', path.join(cenaDir, 'video.mp4'), '-i', audioFile, '-c:v', 'copy', '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-af', 'apad', '-shortest', caminho_tmp],
          pasta,
          signal,
        )
      } else {
        // Sem áudio: muxar vídeo + anullsrc para manter o layout de áudio
        await ffmpeg(
          BINARIO_PADRAO,
          ['-y', '-i', path.join(cenaDir, 'video.mp4'), '-f', 'lavfi', '-i', 'anullsrc', '-c:v', 'copy', '-ar', '48000', '-ac', '2', '-c:a', 'aac', '-af', 'apad', '-shortest', caminho_tmp],
          pasta,
          signal,
        )
      }
      }, signal)
    }

    // Lista do concat demuxer: uma cena por linha, na ordem (spec: "clipes na
    // ordem das cenas"). Caminho relativo ao arquivo, sem barras problemáticas.
    reportar((100 * n_cenas) / total, 'Juntando clipes')
    const nome_lista = `lista_clipes${sufixo_lista}.txt`
    const linhas = ordens.map((o) => `file 'cena_${o}/completo.mp4'`)
    writeFileSync(path.join(pasta, nome_lista), linhas.join('\n') + '\n', 'utf8')

    // episodio-editavel · 3.2: legendas calculadas dos clipes montados; os .srt/.vtt novos ficam
    // em .tmp e só trocam os anteriores depois de o final estar no lugar.
    const legendas = await legendas_do_episodio(dados, ordens, cenas_base, sondar, signal)
    const base = path.join(pasta, nome)
    const srt_tmp = caminho_tmp(`${base}.srt`)
    const vtt_tmp = caminho_tmp(`${base}.vtt`)
    if (legendas.length > 0) {
      writeFileSync(srt_tmp, para_srt(legendas), 'utf8')
      writeFileSync(vtt_tmp, para_vtt(legendas), 'utf8')
    }
    try {
      await gravar_atomico(`${base}.mp4`, async (caminho_tmp) => {
        const entradas = ['-f', 'concat', '-safe', '0', '-i', nome_lista]
        const args =
          legendas.length > 0
            ? [
                '-y', ...entradas, '-i', srt_tmp,
                '-map', '0:v', '-map', '0:a', '-map', '1:s',
                '-c', 'copy', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=por', caminho_tmp,
              ]
            : ['-y', ...entradas, '-c', 'copy', caminho_tmp]
        await ffmpeg(BINARIO_PADRAO, args, pasta, signal)
      }, signal)
      if (legendas.length > 0) {
        renameSync(srt_tmp, `${base}.srt`)
        renameSync(vtt_tmp, `${base}.vtt`)
      } else {
        rmSync(`${base}.srt`, { force: true })
        rmSync(`${base}.vtt`, { force: true })
      }
    } finally {
      rmSync(srt_tmp, { force: true })
      rmSync(vtt_tmp, { force: true })
    }

    const final = `${base}.mp4`
    if (!existsSync(final)) {
      throw new ErroOperacional(
        `O ffmpeg terminou, mas ${nome}.mp4 não foi criado.`,
        'Confira a saída do ffmpeg na tela Render e tente novamente.',
      )
    }

    // D9: metadados ao lado do final; sem ffprobe (ou com erro na sonda), a duração é `null`.
    let duracao_s: number | null = null
    try {
      duracao_s = await sondar(final, signal)
    } catch {
      duracao_s = null
    }
    writeFileSync(
      path.join(pasta, `${nome}.json`),
      JSON.stringify({ duracao_s, tamanho_bytes: statSync(final).size, criado_em: new Date().toISOString() }),
      'utf8',
    )

    // Áudio do episódio ao lado do mp4 (.tmp + rename, como o resto).
    await gravar_atomico(`${base}.m4a`, async (caminho_tmp) => {
      await ffmpeg(BINARIO_PADRAO, ['-y', '-i', final, '-vn', '-c:a', 'copy', caminho_tmp], pasta, signal)
    }, signal)
    reportar(100)
  }
}

// Início de cada cena = soma das durações dos completo.mp4 anteriores (sonda; se nula, a do
// video.mp4; por fim a `duracao_s` da cena). Só entram cenas com fala e audio.wav legível.
async function legendas_do_episodio(
  dados: DadosExportar,
  ordens: number[],
  cenas_base: CenaMontagem[],
  sondar: FuncaoSondar,
  signal?: AbortSignal,
): Promise<Legenda[]> {
  const tentar = async (arquivo: string): Promise<number | null> => {
    try {
      const d = await sondar(arquivo, signal)
      return d !== null && Number.isFinite(d) && d > 0 ? d : null
    } catch {
      return null
    }
  }
  const itens: CenaLegenda[] = []
  let inicio_s = 0
  for (const ordem of ordens) {
    const dir = pasta_cena(dados.workspace, dados.alias, ordem)
    const cena = cenas_base.find((c) => c.ordem === ordem)
    const duracao_clipe_s =
      (await tentar(path.join(dir, 'completo.mp4'))) ?? (await tentar(path.join(dir, 'video.mp4'))) ?? cena?.duracao_s ?? 0
    const wav = path.join(dir, 'audio.wav')
    if (cena && audio_exigido(cena) && existsSync(wav)) {
      const duracao_audio_s = duracao_wav_s(readFileSync(wav).subarray(0, 64 * 1024))
      if (duracao_audio_s !== null) {
        itens.push({ inicio_s, duracao_audio_s, duracao_clipe_s, texto: texto_falado(cena) })
      }
    }
    inicio_s += duracao_clipe_s
  }
  return montar_legendas(itens)
}
