// voz-e-montagem-na-tela · 3.5a · Insumos reais (lavfi) para o teste de export com o ffmpeg de verdade.
// Tudo em pasta temporária do sistema; nunca o workspace real. CPU apenas, sem GPU.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { probes_reais } from '../../backend/ferramentas/ferramentas'
import { caminho_ffprobe } from '../../backend/nucleo/executar_ffmpeg'

// Binário real detectado em `ferramentas/` (independe do PATH); `null` se não houver.
export function ffmpeg_real(): string | null {
  return probes_reais().ffmpeg_binario()
}

// permissao-na-origem: o ffmpeg grava direto no destino (pasta temporária do sistema).
async function rodar(binario: string, args: string[], destino: string): Promise<void> {
  execFileSync(binario, ['-y', '-hide_banner', '-loglevel', 'error', ...args, destino], { windowsHide: true })
}

export interface InsumosReais {
  workspace: string
  alias: string
  pasta_projeto: string
  clipes: string[]
  audio: string
}

// Cria `<tmp>/projetos/<alias>/`: 2 clipes testsrc de 2 s (h264, 320x240, 25 fps) como
// `cena_N/video.mp4` (e cópia `completo.mp4`) e 1 sine 24 kHz mono como `cena_1/audio.wav`.
// A cena 2 fica sem áudio, para o export cobrir também o ramo do `anullsrc`.
export async function gerar_insumos_reais(binario: string, alias = 'real'): Promise<InsumosReais> {
  const workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-ffmpeg-real-'))
  const pasta_projeto = path.join(workspace, 'projetos', alias)
  const clipes: string[] = []
  for (const ordem of [1, 2]) {
    const cena = path.join(pasta_projeto, `cena_${ordem}`)
    mkdirSync(cena, { recursive: true })
    const video = path.join(cena, 'video.mp4')
    await rodar(binario, ['-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=25', '-c:v', 'libx264', '-pix_fmt', 'yuv420p'], video)
    copyFileSync(video, path.join(cena, 'completo.mp4'))
    clipes.push(video)
  }
  const audio = path.join(pasta_projeto, 'cena_1', 'audio.wav')
  await rodar(binario, ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=24000', '-ac', '1'], audio)
  return { workspace, alias, pasta_projeto, clipes, audio }
}

// ffprobe (ao lado do ffmpeg): devolve o JSON de streams e duração do formato.
export function sondar_arquivo(binario: string, arquivo: string): { streams: Array<{ codec_type: string }>; duracao: number } {
  const saida = execFileSync(
    caminho_ffprobe(binario),
    ['-v', 'error', '-show_entries', 'stream=codec_type:format=duration', '-of', 'json', arquivo],
    { windowsHide: true },
  ).toString()
  const dados = JSON.parse(saida) as { streams: Array<{ codec_type: string }>; format: { duration: string } }
  return { streams: dados.streams, duracao: Number(dados.format.duration) }
}
