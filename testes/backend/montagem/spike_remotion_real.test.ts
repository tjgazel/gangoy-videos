// narracao-primeiro · 1.1 · Spike do Remotion: render real de 3 s (pulado sem ffmpeg ou sem navegador).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { createReadStream, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { ensureBrowser, renderMedia, selectComposition } from '@remotion/renderer'
import { bundle } from '@remotion/bundler'
import { ffmpeg_real, sondar_arquivo } from '../../apoio/ffmpeg_real'

const raiz = path.resolve(__dirname, '../../..')
const ffmpeg = ffmpeg_real()
const pasta = mkdtempSync(path.join(tmpdir(), 'gangoy-remotion-'))
let servidor: Server | null = null
let navegador: string | null = null
let base = ''

beforeAll(async () => {
  if (!ffmpeg) return
  const gerar = (args: string[], destino: string) =>
    execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', ...args, destino], { windowsHide: true })
  gerar(['-f', 'lavfi', '-i', 'testsrc=duration=1:size=540x960:rate=1', '-frames:v', '1'], path.join(pasta, 'imagem.png'))
  gerar(['-f', 'lavfi', '-i', 'sine=frequency=440:duration=3:sample_rate=24000', '-ac', '1'], path.join(pasta, 'audio.wav'))
  // Servidor estático efêmero (127.0.0.1): o Chrome do render busca a mídia por URL (D5).
  servidor = createServer((req, res) => {
    const arquivo = path.join(pasta, path.basename(decodeURIComponent(req.url ?? '')))
    if (!existsSync(arquivo)) return void res.writeHead(404).end()
    res.writeHead(200, { 'Access-Control-Allow-Origin': '*' })
    createReadStream(arquivo).pipe(res)
  })
  await new Promise<void>((ok) => servidor!.listen(0, '127.0.0.1', ok))
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`
  try {
    const b = await ensureBrowser()
    navegador = 'path' in b ? b.path : null
  } catch {
    navegador = null
  }
}, 300_000)

afterAll(() => {
  servidor?.close()
  rmSync(pasta, { recursive: true, force: true })
})

describe('spike do Remotion (render real)', () => {
  it('render_3s: uma faixa de vídeo, uma de áudio e 3 s ± 0,2', async (ctx) => {
    if (!ffmpeg || !navegador) return ctx.skip()
    const pronto = path.join(raiz, 'out', 'video-bundle')
    const serveUrl = existsSync(path.join(pronto, 'index.html'))
      ? pronto
      : await bundle({ entryPoint: path.join(raiz, 'compartilhado', 'video', 'raiz.tsx'), rootDir: raiz })
    const linha_do_tempo = {
      versao: 1, fps: 30, largura: 1080, altura: 1920, duracao_s: 3,
      estilo_legenda: { fonte: 'Inter', cor_texto: '#FFFFFF', cor_destaque: '#F5B700', posicao: 'baixo', max_palavras: 4 },
      trilhas: [
        { id: 'c', tipo: 'cenas', itens: [{ id: 'i1', cena_id: 'c1', inicio_s: 0, fim_s: 3, visual: { tipo: 'imagem', arquivo: 'imagem.png', movimento: 'zoom_in' } }] },
        { id: 'n', tipo: 'narracao', itens: [{ id: 'n1', cena_id: 'c1', inicio_s: 0, fim_s: 3, arquivo: 'audio.wav', volume: 1 }] },
        { id: 'l', tipo: 'legenda', itens: [{ id: 'l1', cena_id: 'c1', inicio_s: 0.5, fim_s: 2.5, palavras: [{ texto: 'Olá', inicio_s: 0.5, fim_s: 1.5 }, { texto: 'mundo', inicio_s: 1.5, fim_s: 2.5 }] }] },
      ],
    }
    const inputProps = { linha_do_tempo, urls: { 'imagem.png': `${base}/imagem.png`, 'audio.wav': `${base}/audio.wav` } }
    const composition = await selectComposition({ serveUrl, id: 'Episodio', inputProps, browserExecutable: navegador })
    const saida = path.join(pasta, 'saida.mp4')
    const t0 = Date.now()
    await renderMedia({ composition, serveUrl, codec: 'h264', outputLocation: saida, inputProps, browserExecutable: navegador, logLevel: 'error' })
    const s_por_quadro = (Date.now() - t0) / 1000 / composition.durationInFrames
    console.log(`Remotion: ${s_por_quadro.toFixed(3)} s/quadro (${composition.durationInFrames} quadros, ${composition.width}x${composition.height})`)
    const sonda = sondar_arquivo(ffmpeg, saida)
    expect(sonda.streams.filter((s) => s.codec_type === 'video')).toHaveLength(1)
    expect(sonda.streams.filter((s) => s.codec_type === 'audio')).toHaveLength(1)
    expect(Math.abs(sonda.duracao - 3)).toBeLessThanOrEqual(0.2)
  }, 300_000)
})
