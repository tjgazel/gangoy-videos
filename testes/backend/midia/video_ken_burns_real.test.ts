// video-ken-burns · 3.3 · Clipe real de 1 s com o ffmpeg do app (roda na CPU, sem ComfyUI).
// Pulado quando o ffmpeg (3.3a) ou o ffprobe (3.3b) não existem em `ferramentas/ffmpeg/`.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import path from 'node:path'
import { probes_reais } from '../../../backend/ferramentas/ferramentas'
import { executar_video_ken_burns } from '../../../backend/midia/job_video_ken_burns'
import { pasta_cena } from '../../../backend/nucleo/caminhos'

const binario = probes_reais().ffmpeg_binario()
const ffprobe = binario ? path.join(path.dirname(binario), 'ffprobe.exe') : null

let workspace = ''
let video = ''

describe.skipIf(!binario)('clipe real do job Ken Burns', () => {
  beforeAll(async () => {
    // Pasta temporária dentro de node_modules (ignorada pelo git): nesta máquina o ffmpeg do app
    // recebe "Permission denied" ao gravar em %TEMP%.
    const base = path.join(process.cwd(), 'node_modules', '.tmp-testes')
    mkdirSync(base, { recursive: true })
    workspace = mkdtempSync(path.join(base, 'video-real-'))
    const pasta = pasta_cena(workspace, 'proj', 1)
    mkdirSync(pasta, { recursive: true })
    // PNG 64x64 gerada pelo próprio ffmpeg.
    execFileSync(
      binario!,
      ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=orange:s=64x64',
        '-frames:v', '1', path.join(pasta, 'imagem.png')],
      { windowsHide: true },
    )
    // O piso de 3 s (D-2) vale para o app; o teste força 1 s (24 frames) para ser rápido.
    await executar_video_ken_burns(
      { alias: 'proj', ordem: 1, workspace, seed: 'abc123', duracao_cena_s: 1, resolucao: '720p' },
      { reportar: () => {}, signal: new AbortController().signal },
      { ffmpeg_binario: () => binario, duracao_forcada_s: 1 },
    )
    video = path.join(pasta, 'video.mp4')
  }, 120_000)

  afterAll(() => {
    if (workspace) rmSync(workspace, { recursive: true, force: true })
  })

  it('clipe_real_existe', () => {
    expect(existsSync(video)).toBe(true)
    expect(statSync(video).size).toBeGreaterThan(1024)
  })

  it.skipIf(!ffprobe || !existsSync(ffprobe))('clipe_real_24_frames', () => {
    const saida = execFileSync(
      ffprobe!,
      ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries',
        'stream=nb_read_frames', '-of', 'csv=p=0', video],
      { windowsHide: true, encoding: 'utf8' },
    )
    expect(saida.trim()).toBe('24')
  })
})
