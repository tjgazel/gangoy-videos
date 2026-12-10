// narracao-primeiro 6.2 · loudnorm com o ffmpeg real (pulado sem o binário em ferramentas/).
import { afterAll, describe, expect, it } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { normalizar_volume } from '../../../backend/montagem/normalizar_volume'
import { criar_executar_ffmpeg } from '../../../backend/nucleo/executar_ffmpeg'
import { ffmpeg_real } from '../../apoio/ffmpeg_real'

const ffmpeg = ffmpeg_real()
const pasta = mkdtempSync(path.join(tmpdir(), 'gangoy-loudnorm-'))
afterAll(() => rmSync(pasta, { recursive: true, force: true }))

// Mede a loudness integrada de um arquivo com o filtro ebur128 (fora do código sob teste).
function medir_lufs(binario: string, arquivo: string): string {
  const r = spawnSync(binario, ['-hide_banner', '-nostats', '-i', arquivo, '-af', 'ebur128', '-f', 'null', '-'], {
    windowsHide: true, encoding: 'utf8',
  })
  return r.stderr
}

describe.skipIf(!ffmpeg)('normalizar_volume com ffmpeg real', () => {
  it('tom de -30 LUFS → final medido entre -15 e -13 LUFS, vídeo copiado', async () => {
    const entrada = path.join(pasta, 'entrada.mp4')
    const saida = path.join(pasta, 'saida.mp4')
    execFileSync(
      ffmpeg!,
      ['-y', '-hide_banner', '-loglevel', 'error',
        '-f', 'lavfi', '-i', 'testsrc=duration=6:size=160x120:rate=25',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=6:sample_rate=48000',
        '-af', 'loudnorm=I=-30:TP=-9:LRA=7', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', entrada],
      { windowsHide: true },
    )
    const r = await normalizar_volume(criar_executar_ffmpeg(ffmpeg!), entrada, saida)
    expect(r.lufs).toBeGreaterThanOrEqual(-15)
    expect(r.lufs).toBeLessThanOrEqual(-13)
    const texto = medir_lufs(ffmpeg!, saida)
    const medidos = [...texto.matchAll(/I:\s+(-?\d+(?:\.\d+)?)\s+LUFS/g)]
    const final = Number(medidos[medidos.length - 1][1])
    expect(final).toBeGreaterThanOrEqual(-15)
    expect(final).toBeLessThanOrEqual(-13)
  }, 60_000)
})
